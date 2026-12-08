output "websocket_endpoint" {
  description = "WebSocket API Gateway endpoint URL"
  value       = "${aws_apigatewayv2_api.websocket.api_endpoint}/${aws_apigatewayv2_stage.websocket.name}"
}

output "connections_table_name" {
  description = "DynamoDB table storing active WebSocket connections"
  value       = aws_dynamodb_table.connections.name
}

output "messages_table_name" {
  description = "DynamoDB table storing chat messages"
  value       = aws_dynamodb_table.messages.name
}
