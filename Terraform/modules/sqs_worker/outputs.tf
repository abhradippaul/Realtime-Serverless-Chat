output "lambda_function_name" {
  description = "Python SQS worker Lambda function name"
  value       = aws_lambda_function.worker.function_name
}

output "lambda_function_arn" {
  description = "Python SQS worker Lambda function ARN"
  value       = aws_lambda_function.worker.arn
}
