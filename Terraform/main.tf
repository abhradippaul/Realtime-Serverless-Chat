module "websocket_backend" {
  source       = "./modules/websocket_backend"
  project_name = var.project_name
  stage        = var.stage
  tags         = var.tags
}

module "s3_bucket_for_frontend_storage" {
  source      = "./modules/frontend_s3_bucket"
  bucket_name = var.s3_bucket_for_frontend_storage
  aws_profile = var.aws_profile
  api_url     = module.websocket_backend.websocket_endpoint
  tags        = var.tags
}
