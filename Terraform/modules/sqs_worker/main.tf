locals {
  worker_dir = abspath(var.source_path != "" ? var.source_path : "${path.root}/../Worker")
  zip_path   = abspath(var.lambda_zip_path != "" ? var.lambda_zip_path : "${local.worker_dir}/dist/worker.zip")
}

data "archive_file" "worker" {
  type        = "zip"
  source_dir  = "${local.worker_dir}/src"
  output_path = local.zip_path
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
  name = "${var.project_name}-${var.stage}-worker-lambda-role"

  assume_role_policy = data.aws_iam_policy_document.lambda_assume_role.json

  tags = var.tags
}

resource "aws_iam_role_policy_attachment" "lambda_basic" {
  role       = aws_iam_role.lambda_exec.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

data "aws_iam_policy_document" "lambda_worker_policy" {
  statement {
    effect = "Allow"

    actions = [
      "sqs:ReceiveMessage",
      "sqs:DeleteMessage",
      "sqs:GetQueueAttributes",
      "sqs:ChangeMessageVisibility",
    ]

    resources = [
      var.sqs_queue_arn,
    ]
  }

  statement {
    effect = "Allow"

    actions = [
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
    ]

    resources = [
      var.messages_table_arn,
    ]
  }
}

resource "aws_iam_role_policy" "lambda_worker_policy" {
  name = "${var.project_name}-${var.stage}-worker-lambda-policy"
  role = aws_iam_role.lambda_exec.id

  policy = data.aws_iam_policy_document.lambda_worker_policy.json
}

resource "aws_lambda_function" "worker" {
  function_name    = "${var.project_name}-${var.stage}-sqs-worker"
  role             = aws_iam_role.lambda_exec.arn
  handler          = "handler.handler"
  runtime          = var.runtime
  architectures    = var.architectures
  memory_size      = var.memory_size
  timeout          = var.timeout
  filename         = data.archive_file.worker.output_path
  source_code_hash = data.archive_file.worker.output_base64sha256

  environment {
    variables = {
      MESSAGES_TABLE = var.messages_table_name
    }
  }

  tags = var.tags
}

resource "aws_lambda_event_source_mapping" "sqs" {
  event_source_arn        = var.sqs_queue_arn
  function_name           = aws_lambda_function.worker.arn
  batch_size              = var.batch_size
  function_response_types = ["ReportBatchItemFailures"]
}
