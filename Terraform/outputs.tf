output "frontend_url" {
  value = module.s3_bucket_for_frontend_storage.website_endpoint
}

output "websocket_endpoint" {
  value = module.websocket_backend.websocket_endpoint
}

output "connections_table_name" {
  value = module.websocket_backend.connections_table_name
}

output "messages_table_name" {
  value = module.websocket_backend.messages_table_name
}
