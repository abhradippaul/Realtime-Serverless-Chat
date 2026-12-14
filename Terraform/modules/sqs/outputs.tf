output "queue_url" {
  description = "URL of the delivered messages SQS queue"
  value       = aws_sqs_queue.delivered_messages.url
}

output "queue_arn" {
  description = "ARN of the delivered messages SQS queue"
  value       = aws_sqs_queue.delivered_messages.arn
}

output "queue_name" {
  description = "Name of the delivered messages SQS queue"
  value       = aws_sqs_queue.delivered_messages.name
}

output "dlq_arn" {
  description = "ARN of the delivered messages dead-letter queue"
  value       = aws_sqs_queue.dlq.arn
}
