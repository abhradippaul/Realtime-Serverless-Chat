import json
import os
import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

os.environ.setdefault("MESSAGES_TABLE", "test-messages-table")

mock_table = MagicMock()
mock_dynamodb = MagicMock()
mock_dynamodb.Table.return_value = mock_table
mock_boto3 = MagicMock()
mock_boto3.resource.return_value = mock_dynamodb

with patch.dict(sys.modules, {"boto3": mock_boto3}):
    import handler


class WorkerHandlerTests(unittest.TestCase):
    def setUp(self):
        mock_table.reset_mock()

    def test_persists_room_message(self):
        body = {
            "id": "msg-1",
            "sender": {"id": "guest-a", "name": "Guest-a"},
            "recipient": None,
            "text": "Hello room",
            "sentAt": "2026-12-10T17:00:00.000Z",
            "status": "sent",
            "deliveredConnections": 3,
            "deliveredAt": "2026-12-10T17:00:00.100Z",
        }
        result = handler.handler(
            {"Records": [{"messageId": "sqs-1", "body": json.dumps(body)}]},
            None,
        )

        self.assertEqual(result, {"batchItemFailures": []})
        mock_table.put_item.assert_called_once()
        item = mock_table.put_item.call_args.kwargs["Item"]
        self.assertEqual(item["messageId"], "msg-1")
        self.assertEqual(item["threadId"], "general")
        self.assertEqual(item["deliveredConnections"], 3)
        self.assertNotIn("recipientId", item)

    def test_persists_direct_message_with_sorted_thread_id(self):
        body = {
            "id": "msg-2",
            "sender": {"id": "guest-z", "name": "Guest-z"},
            "recipient": {"id": "guest-a", "name": "Guest-a"},
            "text": "Secret hi",
            "sentAt": "2026-12-10T17:01:00.000Z",
        }
        result = handler.handler(
            {"Records": [{"messageId": "sqs-2", "body": json.dumps(body)}]},
            None,
        )

        self.assertEqual(result, {"batchItemFailures": []})
        item = mock_table.put_item.call_args.kwargs["Item"]
        self.assertEqual(item["threadId"], "dm:guest-a:guest-z")
        self.assertEqual(item["recipientId"], "guest-a")

    def test_reports_batch_item_failure_on_error(self):
        mock_table.put_item.side_effect = RuntimeError("DynamoDB error")
        body = {
            "id": "msg-3",
            "sender": {"id": "guest-a", "name": "Guest-a"},
            "recipient": None,
            "text": "Fail me",
            "sentAt": "2026-12-10T17:02:00.000Z",
        }
        result = handler.handler(
            {"Records": [{"messageId": "sqs-3", "body": json.dumps(body)}]},
            None,
        )

        self.assertEqual(result, {"batchItemFailures": [{"itemIdentifier": "sqs-3"}]})


if __name__ == "__main__":
    unittest.main()
