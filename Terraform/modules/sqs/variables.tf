variable "project_name" {
  description = "Project name prefix for SQS queues"
  type        = string
}

variable "stage" {
  description = "Deployment stage name"
  type        = string
  default     = "dev"
}

variable "visibility_timeout_seconds" {
  description = "Visibility timeout for the delivered messages queue in seconds"
  type        = number
  default     = 30
}

variable "message_retention_seconds" {
  description = "Message retention period in seconds"
  type        = number
  default     = 345600
}

variable "max_receive_count" {
  description = "Maximum receives before sending a message to the DLQ"
  type        = number
  default     = 3
}

variable "tags" {
  description = "Tags to apply to SQS resources"
  type        = map(string)
  default     = {}
}
