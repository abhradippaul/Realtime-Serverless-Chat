output "frontend_url" {
  value = module.s3_bucket_for_frontend_storage.website_endpoint
}

output "websocket_endpoint" {
  value = module.api_gateway.websocket_endpoint
}

output "connections_table_name" {
  value = module.dynamodb.connections_table_name
}

output "delivered_messages_queue_url" {
  value = module.sqs.queue_url
}

output "messages_table_name" {
  value = module.dynamodb.messages_table_name
}

output "worker_lambda_function_name" {
  value = module.sqs_worker.lambda_function_name
}
