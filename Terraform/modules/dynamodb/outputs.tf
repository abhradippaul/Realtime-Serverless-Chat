output "connections_table_name" {
  description = "DynamoDB table name for active WebSocket connections"
  value       = aws_dynamodb_table.connections.name
}

output "connections_table_arn" {
  description = "DynamoDB table ARN for active WebSocket connections"
  value       = aws_dynamodb_table.connections.arn
}
