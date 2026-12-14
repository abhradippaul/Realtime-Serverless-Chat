import json
import os
import boto3

MESSAGES_TABLE = os.environ["MESSAGES_TABLE"]

dynamodb = boto3.resource("dynamodb")
table = dynamodb.Table(MESSAGES_TABLE)


def _thread_id(sender_id: str, recipient: dict | None) -> str:
    if not recipient or not recipient.get("id"):
        return "general"
    participants = sorted([sender_id, recipient["id"]])
    return f"dm:{participants[0]}:{participants[1]}"


def _to_item(payload: dict, sqs_message_id: str | None) -> dict:
    sender = payload["sender"]
    recipient = payload.get("recipient")
    sent_at = payload["sentAt"]

    raw_item = {
        "messageId": payload["id"],
        "threadId": _thread_id(sender["id"], recipient),
        "senderId": sender["id"],
        "senderName": sender["name"],
        "recipientId": recipient["id"] if recipient else None,
        "recipientName": recipient["name"] if recipient else None,
        "text": payload["text"],
        "sentAt": sent_at,
        "status": payload.get("status", "delivered"),
        "deliveredConnections": int(payload.get("deliveredConnections", 1)),
        "deliveredAt": payload.get("deliveredAt", sent_at),
        "sqsMessageId": sqs_message_id,
    }
    return {k: v for k, v in raw_item.items() if v is not None}


def handler(event: dict, context: object) -> dict:
    batch_item_failures = []

    for record in event.get("Records", []):
        sqs_message_id = record.get("messageId")
        try:
            payload = json.loads(record["body"])
            item = _to_item(payload, sqs_message_id)
            table.put_item(Item=item)
        except Exception as exc:
            print(f"Failed to process SQS record {sqs_message_id}: {exc}")
            if sqs_message_id:
                batch_item_failures.append({"itemIdentifier": sqs_message_id})

    return {"batchItemFailures": batch_item_failures}
