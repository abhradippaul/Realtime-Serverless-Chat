module "dynamodb" {
  source       = "./modules/dynamodb"
  project_name = var.project_name
  stage        = var.stage
  tags         = var.tags
}

module "websocket_backend" {
  source                 = "./modules/websocket_backend"
  project_name           = var.project_name
  stage                  = var.stage
  connections_table_name = module.dynamodb.connections_table_name
  connections_table_arn  = module.dynamodb.connections_table_arn
  runtime                = var.lambda_runtime
  architectures          = var.lambda_architectures
  memory_size            = var.lambda_memory_size
  timeout                = var.lambda_timeout
  tags                   = var.tags
}

module "api_gateway" {
  source               = "./modules/api_gateway"
  project_name         = var.project_name
  stage                = var.stage
  lambda_function_name = module.websocket_backend.lambda_function_name
  lambda_invoke_arn    = module.websocket_backend.lambda_invoke_arn
  tags                 = var.tags
}

module "s3_bucket_for_frontend_storage" {
  source      = "./modules/frontend_s3_bucket"
  bucket_name = var.s3_bucket_for_frontend_storage
  aws_profile = var.aws_profile
  api_url     = module.api_gateway.websocket_endpoint
  tags        = var.tags
}
