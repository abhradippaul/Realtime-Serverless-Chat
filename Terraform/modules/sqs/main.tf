resource "aws_sqs_queue" "dlq" {
  name                      = "${var.project_name}-${var.stage}-delivered-messages-dlq"
  message_retention_seconds = 1209600

  tags = var.tags
}

resource "aws_sqs_queue" "delivered_messages" {
  name                       = "${var.project_name}-${var.stage}-delivered-messages"
  visibility_timeout_seconds = var.visibility_timeout_seconds
  message_retention_seconds  = var.message_retention_seconds

  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.dlq.arn
    maxReceiveCount     = var.max_receive_count
  })

  tags = var.tags
}
