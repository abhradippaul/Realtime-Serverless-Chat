output "connections_table_name" {
  description = "DynamoDB table name for active WebSocket connections"
  value       = aws_dynamodb_table.connections.name
}

output "connections_table_arn" {
  description = "DynamoDB table ARN for active WebSocket connections"
  value       = aws_dynamodb_table.connections.arn
}

output "messages_table_name" {
  description = "DynamoDB table name for persisted chat messages"
  value       = aws_dynamodb_table.messages.name
}

output "messages_table_arn" {
  description = "DynamoDB table ARN for persisted chat messages"
  value       = aws_dynamodb_table.messages.arn
}
