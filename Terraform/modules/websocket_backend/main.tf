data "aws_region" "current" {}
data "aws_caller_identity" "current" {}

locals {
  zip_path = abspath(var.lambda_zip_path != "" ? var.lambda_zip_path : "${path.root}/../Backend/dist/lambda.zip")
  routes   = toset(["$connect", "$disconnect", "$default", "getSnapshot", "sendMessage"])
}

resource "aws_dynamodb_table" "connections" {
  name         = "${var.project_name}-${var.stage}-connections"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "connectionId"

  attribute {
    name = "connectionId"
    type = "S"
  }

  ttl {
    attribute_name = "ttl"
    enabled        = true
  }

  tags = var.tags
}

resource "aws_dynamodb_table" "messages" {
  name         = "${var.project_name}-${var.stage}-messages"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "room"
  range_key    = "sentAtId"

  attribute {
    name = "room"
    type = "S"
  }

  attribute {
    name = "sentAtId"
    type = "S"
  }

  ttl {
    attribute_name = "ttl"
    enabled        = true
  }

  tags = var.tags
}

resource "aws_apigatewayv2_api" "websocket" {
  name                       = "${var.project_name}-${var.stage}-ws"
  protocol_type              = "WEBSOCKET"
  route_selection_expression = "$request.body.action"

  tags = var.tags
}

resource "aws_iam_role" "lambda_exec" {
  name = "${var.project_name}-${var.stage}-ws-lambda-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Principal = {
          Service = "lambda.amazonaws.com"
        }
        Action = "sts:AssumeRole"
      }
    ]
  })

  tags = var.tags
}

resource "aws_iam_role_policy_attachment" "lambda_basic" {
  role       = aws_iam_role.lambda_exec.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

resource "aws_iam_role_policy" "lambda_ws_policy" {
  name = "${var.project_name}-${var.stage}-ws-lambda-policy"
  role = aws_iam_role.lambda_exec.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "dynamodb:PutItem",
          "dynamodb:GetItem",
          "dynamodb:DeleteItem",
          "dynamodb:Scan",
          "dynamodb:Query",
          "dynamodb:UpdateItem"
        ]
        Resource = [
          aws_dynamodb_table.connections.arn,
          aws_dynamodb_table.messages.arn
        ]
      },
      {
        Effect = "Allow"
        Action = [
          "execute-api:ManageConnections"
        ]
        Resource = [
          "arn:aws:execute-api:${data.aws_region.current.region}:${data.aws_caller_identity.current.account_id}:${aws_apigatewayv2_api.websocket.id}/*/@connections/*"
        ]
      }
    ]
  })
}

resource "aws_lambda_function" "websocket" {
  function_name    = "${var.project_name}-${var.stage}-ws"
  role             = aws_iam_role.lambda_exec.arn
  handler          = "index.handler"
  runtime          = "nodejs22.x"
  architectures    = ["arm64"]
  memory_size      = 256
  timeout          = 10
  filename         = local.zip_path
  source_code_hash = filebase64sha256(local.zip_path)

  environment {
    variables = {
      CONNECTIONS_TABLE = aws_dynamodb_table.connections.name
      MESSAGES_TABLE    = aws_dynamodb_table.messages.name
      HISTORY_LIMIT     = tostring(var.history_limit)
      MESSAGE_LIMIT     = tostring(var.message_limit)
    }
  }

  tags = var.tags
}

resource "aws_apigatewayv2_integration" "lambda" {
  api_id                    = aws_apigatewayv2_api.websocket.id
  integration_type          = "AWS_PROXY"
  integration_uri           = aws_lambda_function.websocket.invoke_arn
  content_handling_strategy = "CONVERT_TO_TEXT"
}

resource "aws_apigatewayv2_route" "routes" {
  for_each = local.routes

  api_id    = aws_apigatewayv2_api.websocket.id
  route_key = each.key
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_lambda_permission" "apigw" {
  statement_id  = "AllowAPIGatewayInvoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.websocket.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.websocket.execution_arn}/*/*"
}

resource "aws_apigatewayv2_deployment" "websocket" {
  api_id = aws_apigatewayv2_api.websocket.id

  triggers = {
    redeployment = sha1(jsonencode([
      aws_apigatewayv2_route.routes,
      aws_apigatewayv2_integration.lambda
    ]))
  }

  lifecycle {
    create_before_destroy = true
  }

  depends_on = [aws_apigatewayv2_route.routes]
}

resource "aws_apigatewayv2_stage" "websocket" {
  api_id        = aws_apigatewayv2_api.websocket.id
  name          = var.stage
  deployment_id = aws_apigatewayv2_deployment.websocket.id

  tags = var.tags
}
