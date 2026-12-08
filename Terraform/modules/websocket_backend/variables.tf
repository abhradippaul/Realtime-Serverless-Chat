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

variable "history_limit" {
  description = "Maximum number of recent messages returned on snapshot"
  type        = number
  default     = 300
}

variable "message_limit" {
  description = "Maximum allowed message length in characters"
  type        = number
  default     = 1000
}

variable "tags" {
  description = "Tags to apply to resources"
  type        = map(string)
  default     = {}
}
