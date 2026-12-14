variable "aws_region" {
  description = "AWS region to deploy resources to"
  type        = string
  default     = "ap-south-1"
}

variable "aws_profile" {
  description = "AWS profile to use for authentication"
  type        = string
  default     = "pa-abhradip"
}

variable "project_name" {
  description = "Project name"
  type        = string
  default     = "realtime-serverless-chat"
}

variable "stage" {
  description = "Deployment stage name"
  type        = string
  default     = "dev"
}

variable "tags" {
  type        = map(string)
  description = "Tags to apply to the S3 bucket."
  default = {
    Name        = "Realtime-Serverless-Chat"
    Environment = "Dev"
    Project     = "Realtime-Serverless-Chat"
  }
}

variable "s3_bucket_for_frontend_storage" {
  default     = "realtime-serverless-chat-frontend-bucket"
  type        = string
  description = "S3 bucket for frontend storage"
}

variable "lambda_runtime" {
  description = "Lambda function runtime"
  type        = string
  default     = "nodejs24.x"
}

variable "lambda_architectures" {
  description = "Instruction set architecture for the Lambda function"
  type        = list(string)
  default     = ["arm64"]
}

variable "lambda_memory_size" {
  description = "Amount of memory in MB for the Lambda function"
  type        = number
  default     = 128
}

variable "lambda_timeout" {
  description = "Lambda function timeout in seconds"
  type        = number
  default     = 10
}

variable "worker_lambda_runtime" {
  description = "Python worker Lambda function runtime"
  type        = string
  default     = "python3.13"
}

variable "worker_lambda_memory_size" {
  description = "Amount of memory in MB for the Python worker Lambda function"
  type        = number
  default     = 128
}

variable "worker_lambda_timeout" {
  description = "Python worker Lambda function timeout in seconds"
  type        = number
  default     = 30
}
