output "lambda_function_name" {
  description = "WebSocket Lambda function name"
  value       = aws_lambda_function.websocket.function_name
}

output "lambda_invoke_arn" {
  description = "WebSocket Lambda invoke ARN"
  value       = aws_lambda_function.websocket.invoke_arn
}
