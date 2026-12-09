variable "project_name" {
  description = "Project name prefix for DynamoDB tables"
  type        = string
}

variable "stage" {
  description = "Deployment stage name"
  type        = string
}

variable "tags" {
  description = "Tags to apply to DynamoDB tables"
  type        = map(string)
  default     = {}
}
