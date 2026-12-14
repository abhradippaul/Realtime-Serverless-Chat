variable "project_name" {
  description = "Project name prefix for AWS resources"
  type        = string
}

variable "stage" {
  description = "Deployment stage name"
  type        = string
  default     = "dev"
}

variable "lambda_zip_path" {
  description = "Path to the packaged Lambda zip file"
  type        = string
  default     = ""
}

variable "connections_table_name" {
  description = "DynamoDB table name for active WebSocket connections"
  type        = string
}

variable "connections_table_arn" {
  description = "DynamoDB table ARN for active WebSocket connections"
  type        = string
}

variable "messages_table_name" {
  description = "DynamoDB table name for persisted chat messages"
  type        = string
  default     = ""
}

variable "messages_table_arn" {
  description = "DynamoDB table ARN for persisted chat messages"
  type        = string
  default     = ""
}

variable "delivered_messages_queue_url" {
  description = "SQS queue URL for messages delivered over WebSocket"
  type        = string
  default     = ""
}

variable "delivered_messages_queue_arn" {
  description = "SQS queue ARN for messages delivered over WebSocket"
  type        = string
  default     = ""
}

variable "message_limit" {
  description = "Maximum allowed message length in characters"
  type        = number
  default     = 1000
}

variable "runtime" {
  description = "Lambda function runtime"
  type        = string
  default     = "nodejs22.x"
}

variable "architectures" {
  description = "Instruction set architecture for the Lambda function"
  type        = list(string)
  default     = ["arm64"]
}

variable "memory_size" {
  description = "Amount of memory in MB for the Lambda function"
  type        = number
  default     = 256
}

variable "timeout" {
  description = "Lambda function timeout in seconds"
  type        = number
  default     = 10
}

variable "tags" {
  description = "Tags to apply to resources"
  type        = map(string)
  default     = {}
}
