module "dynamodb" {
  source       = "./modules/dynamodb"
  project_name = var.project_name
  stage        = var.stage
  tags         = var.tags
}

module "sqs" {
  source       = "./modules/sqs"
  project_name = var.project_name
  stage        = var.stage
  tags         = var.tags
}

module "websocket_backend" {
  source                       = "./modules/websocket_backend"
  project_name                 = var.project_name
  stage                        = var.stage
  connections_table_name       = module.dynamodb.connections_table_name
  connections_table_arn        = module.dynamodb.connections_table_arn
  messages_table_name          = module.dynamodb.messages_table_name
  messages_table_arn           = module.dynamodb.messages_table_arn
  delivered_messages_queue_url = module.sqs.queue_url
  delivered_messages_queue_arn = module.sqs.queue_arn
  runtime                      = var.lambda_runtime
  architectures                = var.lambda_architectures
  memory_size                  = var.lambda_memory_size
  timeout                      = var.lambda_timeout
  tags                         = var.tags
}

module "api_gateway" {
  source               = "./modules/api_gateway"
  project_name         = var.project_name
  stage                = var.stage
  lambda_function_name = module.websocket_backend.lambda_function_name
  lambda_invoke_arn    = module.websocket_backend.lambda_invoke_arn
  tags                 = var.tags
}

module "sqs_worker" {
  source              = "./modules/sqs_worker"
  project_name        = var.project_name
  stage               = var.stage
  sqs_queue_arn       = module.sqs.queue_arn
  messages_table_name = module.dynamodb.messages_table_name
  messages_table_arn  = module.dynamodb.messages_table_arn
  runtime             = var.worker_lambda_runtime
  architectures       = var.lambda_architectures
  memory_size         = var.worker_lambda_memory_size
  timeout             = var.worker_lambda_timeout
  tags                = var.tags
}

module "s3_bucket_for_frontend_storage" {
  source        = "./modules/frontend_s3_bucket"
  bucket_name   = var.s3_bucket_for_frontend_storage
  aws_profile   = var.aws_profile
  websocket_url = module.api_gateway.websocket_endpoint
  tags          = var.tags
}
