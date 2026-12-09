output "frontend_url" {
  value = module.s3_bucket_for_frontend_storage.website_endpoint
}

output "websocket_endpoint" {
  value = module.api_gateway.websocket_endpoint
}

output "connections_table_name" {
  value = module.dynamodb.connections_table_name
}
