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
