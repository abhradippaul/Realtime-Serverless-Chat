variable "project_name" {
  description = "Project name prefix for API Gateway"
  type        = string
}

variable "stage" {
  description = "Deployment stage name"
  type        = string
}

variable "lambda_function_name" {
  description = "Name of the target Lambda function"
  type        = string
}

variable "lambda_invoke_arn" {
  description = "Invoke ARN of the target Lambda function"
  type        = string
}

variable "routes" {
  description = "WebSocket route keys to wire to the Lambda integration"
  type        = set(string)
  default     = ["$connect", "$disconnect", "$default", "getSnapshot", "getMessages", "sendMessage", "markDelivered", "markSeen"]
}

variable "tags" {
  description = "Tags to apply to API Gateway resources"
  type        = map(string)
  default     = {}
}
