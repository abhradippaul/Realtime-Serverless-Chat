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
  description = "Path to the packaged Python worker Lambda zip file"
  type        = string
  default     = ""
}

variable "source_path" {
  description = "Path to the Worker project directory (defaults to ../Worker relative to root)."
  type        = string
  default     = ""
}

variable "sqs_queue_arn" {
  description = "ARN of the SQS queue triggering the worker"
  type        = string
}

variable "messages_table_name" {
  description = "DynamoDB table name for persisted chat messages"
  type        = string
}

variable "messages_table_arn" {
  description = "DynamoDB table ARN for persisted chat messages"
  type        = string
}

variable "batch_size" {
  description = "Maximum number of SQS records per Lambda invocation"
  type        = number
  default     = 10
}

variable "runtime" {
  description = "Python Lambda function runtime"
  type        = string
  default     = "python3.12"
}

variable "architectures" {
  description = "Instruction set architecture for the Lambda function"
  type        = list(string)
  default     = ["arm64"]
}

variable "memory_size" {
  description = "Amount of memory in MB for the Lambda function"
  type        = number
  default     = 128
}

variable "timeout" {
  description = "Lambda function timeout in seconds"
  type        = number
  default     = 30
}

variable "tags" {
  description = "Tags to apply to resources"
  type        = map(string)
  default     = {}
}
