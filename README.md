# Realtime Serverless Chat

A full-stack, event-driven realtime chat application built on AWS serverless services with a React + TypeScript frontend, a Node.js WebSocket Lambda backend, an SQS-backed Python persistence worker, and modular Terraform infrastructure.

![Architecture Diagram](./Diagram.png)

## Features

- **Realtime Messaging**: Bidirectional WebSocket communication via Amazon API Gateway v2.
- **Public Room & Direct Messages**: Broadcast to the `#general` room or send 1:1 direct messages (`dm:<id1>:<id2>`).
- **Live Presence**: Tracks online guests in DynamoDB with automatic cleanup via `ttl` (24h) and `$disconnect` / `410 Gone` handling.
- **Delivery & Read Receipts**: Supports `sent`, `delivered`, and `seen` message status updates (`markDelivered`, `markSeen`).
- **Async Message Persistence**: Delivered messages are pushed to Amazon SQS and persisted asynchronously to DynamoDB by a Python Lambda worker with Dead-Letter Queue (DLQ) support and partial batch failure reporting.
- **History & Snapshots**: Loads recent room and DM thread history on connect (`getSnapshot`) and on-demand (`getMessages`) using a DynamoDB Global Secondary Index (`ThreadIndex`).
- **Automated Frontend Hosting**: Terraform builds the Vite app with the provisioned WebSocket endpoint, gzips JS/CSS assets, and syncs them to an S3 static website bucket.

## Architecture & Project Structure

```text
.
├── Backend/                 # Node.js 24 TypeScript WebSocket Lambda
│   ├── src/index.ts         # WebSocket route handlers ($connect, $disconnect, sendMessage, etc.)
│   └── package.json         # esbuild bundle + zip script (dist/lambda.zip)
├── Frontend/                # React 19 + TypeScript + Vite 8 SPA
│   ├── src/useChat.ts       # WebSocket client state, reconnects, unread counts & receipts
│   ├── src/chatProtocol.ts  # Shared protocol types and limits
│   └── src/App.tsx          # Chat UI
├── Worker/                  # Python 3.13 SQS consumer Lambda
│   ├── src/handler.py       # Persists delivered messages from SQS into DynamoDB
│   └── tests/test_handler.py
├── Terraform/               # Modular IaC for AWS
│   ├── main.tf              # Root module wiring
│   ├── backend.tf           # Remote S3 state configuration
│   ├── variables.tf         # Configurable region, profile, stage, Lambda settings
│   ├── outputs.tf           # Frontend URL, WebSocket endpoint, table & queue names
│   └── modules/
│       ├── api_gateway/     # API Gateway v2 WebSocket API & routes
│       ├── dynamodb/        # Connections & Messages tables (with ThreadIndex GSI)
│       ├── frontend_s3_bucket/ # S3 static website hosting + local-exec build/sync
│       ├── sqs/             # Delivered messages queue + DLQ
│       ├── sqs_worker/      # Python Lambda + SQS event source mapping
│       └── websocket_backend/ # Node.js Lambda + IAM policies
└── Diagram.png              # System architecture diagram
```

## WebSocket Protocol

API Gateway routes messages using `$request.body.action`:

| Action | Direction | Description |
| :--- | :--- | :--- |
| `$connect` | Client → Server | Registers `connectionId`, `guestId`, and `name` query params; broadcasts updated `presence`. |
| `$disconnect` | Client → Server | Removes connection and broadcasts updated `presence`. |
| `getSnapshot` | Client → Server | Returns `snapshot` with current `guest`, `online` users, and recent messages across `#general` and active DM threads. |
| `getMessages` | Client → Server | Queries message history for `#general` or a specific `peerId` DM thread. |
| `sendMessage` | Client → Server | Sends a room or direct message (up to 1000 chars), broadcasts to targets, and enqueues to SQS. |
| `markDelivered` / `markSeen` | Client → Server | Relays `delivered` or `seen` receipts to the original sender's active connections. |

## Prerequisites

- **Node.js** (v24+ recommended) & **pnpm** (`^12.29.0`)
- **Python** (3.13+)
- **Terraform** (with `use_lockfile` S3 backend support)
- **AWS CLI** configured with an appropriate profile (default in `Terraform/variables.tf` is `pa-abhradip` in `ap-south-1`)
- **zip** & **gzip** (used by backend packaging and frontend S3 deployment)

## Local Development

### 1. Frontend

```bash
cd Frontend
pnpm install
VITE_WEBSOCKET_URL="wss://<your-api-id>.execute-api.<region>.amazonaws.com/<stage>" pnpm dev
```

Available scripts in `Frontend/package.json`:
- `pnpm dev` — Start Vite dev server
- `pnpm build` — Type-check and build production bundle
- `pnpm lint` — Run ESLint

### 2. Backend

```bash
cd Backend
pnpm install
pnpm typecheck
pnpm build   # Outputs dist/index.mjs and dist/lambda.zip
```

### 3. Worker Tests

```bash
cd Worker
python3 -m unittest discover -s tests -v
```

## Deployment (Terraform)

> **Note:** `Terraform/backend.tf` and `Terraform/variables.tf` reference a specific S3 state bucket, AWS profile (`pa-abhradip`), and frontend bucket name. Update those values (or pass `-var` / `-backend-config` overrides) for your own AWS account before deploying.

1. **Build the WebSocket Lambda package** (required before `terraform apply` so `Backend/dist/lambda.zip` exists):

   ```bash
   cd Backend
   pnpm install
   pnpm build
   ```

2. **Initialize and apply Terraform**:

   ```bash
   cd ../Terraform
   terraform init
   terraform plan
   terraform apply
   ```

   `terraform apply` provisions all AWS resources, packages `Worker/src` into `Worker/dist/worker.zip`, builds `Frontend/` with the generated `VITE_WEBSOCKET_URL`, and syncs the gzipped assets to S3.

3. **Retrieve outputs**:

   ```bash
   terraform output
   ```

   Outputs include `frontend_url`, `websocket_endpoint`, `connections_table_name`, `messages_table_name`, `delivered_messages_queue_url`, and `worker_lambda_function_name`.

## Cleanup

To tear down all provisioned AWS resources:

```bash
cd Terraform
terraform destroy
```
