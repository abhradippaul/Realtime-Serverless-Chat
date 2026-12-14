resource "aws_dynamodb_table" "connections" {
  name         = "${var.project_name}-${var.stage}-connections"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "connectionId"

  attribute {
    name = "connectionId"
    type = "S"
  }

  ttl {
    attribute_name = "ttl"
    enabled        = true
  }

  tags = var.tags
}

resource "aws_dynamodb_table" "messages" {
  name         = "${var.project_name}-${var.stage}-messages"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "messageId"

  attribute {
    name = "messageId"
    type = "S"
  }

  attribute {
    name = "threadId"
    type = "S"
  }

  attribute {
    name = "sentAt"
    type = "S"
  }

  global_secondary_index {
    name            = "ThreadIndex"
    projection_type = "ALL"

    key_schema {
      attribute_name = "threadId"
      key_type       = "HASH"
    }

    key_schema {
      attribute_name = "sentAt"
      key_type       = "RANGE"
    }
  }

  tags = var.tags
}
