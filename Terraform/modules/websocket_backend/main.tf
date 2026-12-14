data "aws_region" "current" {}
data "aws_caller_identity" "current" {}

locals {
  zip_path = abspath(var.lambda_zip_path != "" ? var.lambda_zip_path : "${path.root}/../Backend/dist/lambda.zip")
}

data "aws_iam_policy_document" "lambda_assume_role" {
  statement {
    effect = "Allow"

    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }

    actions = ["sts:AssumeRole"]
  }
}

resource "aws_iam_role" "lambda_exec" {
  name = "${var.project_name}-${var.stage}-ws-lambda-role"

  assume_role_policy = data.aws_iam_policy_document.lambda_assume_role.json

  tags = var.tags
}

resource "aws_iam_role_policy_attachment" "lambda_basic" {
  role       = aws_iam_role.lambda_exec.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

data "aws_iam_policy_document" "lambda_ws_policy" {
  statement {
    effect = "Allow"

    actions = [
      "dynamodb:PutItem",
      "dynamodb:GetItem",
      "dynamodb:DeleteItem",
      "dynamodb:Scan",
      "dynamodb:Query",
      "dynamodb:UpdateItem",
    ]

    resources = [
      var.connections_table_arn,
    ]
  }

  statement {
    effect = "Allow"

    actions = [
      "execute-api:ManageConnections",
    ]

    resources = [
      "arn:aws:execute-api:${data.aws_region.current.region}:${data.aws_caller_identity.current.account_id}:*/*/@connections/*",
    ]
  }

  dynamic "statement" {
    for_each = var.messages_table_arn != "" ? [var.messages_table_arn] : []
    content {
      effect = "Allow"

      actions = [
        "dynamodb:Query",
      ]

      resources = [
        statement.value,
        "${statement.value}/index/*",
      ]
    }
  }

  dynamic "statement" {
    for_each = var.delivered_messages_queue_arn != "" ? [var.delivered_messages_queue_arn] : []
    content {
      effect = "Allow"

      actions = [
        "sqs:SendMessage",
      ]

      resources = [
        statement.value,
      ]
    }
  }
}

resource "aws_iam_role_policy" "lambda_ws_policy" {
  name = "${var.project_name}-${var.stage}-ws-lambda-policy"
  role = aws_iam_role.lambda_exec.id

  policy = data.aws_iam_policy_document.lambda_ws_policy.json
}

resource "aws_lambda_function" "websocket" {
  function_name    = "${var.project_name}-${var.stage}-ws"
  role             = aws_iam_role.lambda_exec.arn
  handler          = "index.handler"
  runtime          = var.runtime
  architectures    = var.architectures
  memory_size      = var.memory_size
  timeout          = var.timeout
  filename         = local.zip_path
  source_code_hash = filebase64sha256(local.zip_path)

  environment {
    variables = {
      CONNECTIONS_TABLE            = var.connections_table_name
      MESSAGES_TABLE               = var.messages_table_name
      MESSAGE_LIMIT                = tostring(var.message_limit)
      DELIVERED_MESSAGES_QUEUE_URL = var.delivered_messages_queue_url
    }
  }

  tags = var.tags
}
