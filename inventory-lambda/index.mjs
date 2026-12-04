// inventory-lambda/index.mjs
// Handles: GET /api/admin/inventory
//          PUT /api/admin/inventory/{productId}/variation/{variationId}/cost
//          POST /api/admin/inventory/{productId}/variation/{variationId}/movement
//          GET /api/admin/inventory/{productId}/variation/{variationId}/movements
//          PATCH /api/admin/inventory/{productId}/variation/{variationId}/status

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  UpdateCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "node:crypto";

// ─── AWS Clients ─────────────────────────────────────────────────────────────
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});

// ─── Table names ─────────────────────────────────────────────────────────────
const TABLE_PRODUCTS  = "md-products";
const TABLE_MOVEMENTS = "md-stock-movements";

// ─── CORS / allowed origins ───────────────────────────────────────────────────
const ALLOWED_ORIGINS = [
  "https://dashboard.meninadourada.shop",
  "https://meninadourada.shop",
  "http://localhost:3000",
];

let _currentEvent = null;

function resolveOrigin(event) {
  const origin = event?.headers?.origin || event?.headers?.Origin || "";
  return ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
}

function resp(statusCode, body, extraHeaders = {}) {
  const origin = _currentEvent ? resolveOrigin(_currentEvent) : ALLOWED_ORIGINS[0];
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "OPTIONS,GET,POST,PUT,PATCH,DELETE",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
      "Access-Control-Max-Age": "86400",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
      "Vary": "Accept-Encoding",
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  };
}

// ─── Auth — copied exactly from leads-coupons-lambda pattern ─────────────────
function extractCognitoSub(event) {
  const auth = event?.headers?.authorization || event?.headers?.Authorization || "";
  if (!auth.startsWith("Bearer ")) return null;
  try {
    const payload = auth.split(".")[1];
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return decoded.sub || decoded["cognito:username"] || null;
  } catch {
    return null;
  }
}

function requireAuth(event) {
  const sub = extractCognitoSub(event);
  if (!sub) return resp(401, { message: "Não autorizado" });
  return null;
}

// ─── Routing ──────────────────────────────────────────────────────────────────
function getRoute(event) {
  const method =
    event?.requestContext?.http?.method ||
    event?.httpMethod ||
    event?.requestContext?.httpMethod ||
    "GET";
  let path =
    event?.requestContext?.http?.path ||
    event?.rawPath ||
    event?.path ||
    "/";
  // Strip stage prefix (e.g. /prod, /dev) — same pattern as products-lambda and leads-coupons-lambda
  path = path.replace(/^\/prod(\/|$)/, "/").replace(/\/$/, "") || "/";
  return { method: method.toUpperCase(), path };
}

function parseBody(event) {
  try {
    const raw = event?.body || "{}";
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function now() {
  return new Date().toISOString();
}

function fmtBRL(n) {
  return Number(n || 0).toFixed(2);
}

// ─── HANDLER: GET /api/admin/inventory ───────────────────────────────────────
// Reads all products + their variations from md-products (read-only)
async function listInventoryHandler(event) {
  const authErr = requireAuth(event);
  if (authErr) return authErr;

  // 1. Scan for all PRODUCT head records
  const scanResult = await ddb.send(
    new ScanCommand({
      TableName: TABLE_PRODUCTS,
      FilterExpression: "#sk = :product",
      ExpressionAttributeNames: { "#sk": "SK" },
      ExpressionAttributeValues: { ":product": "PRODUCT" },
    })
  );

  const productHeads = scanResult.Items || [];

  // 2. For each product, query its VARIATION records
  const products = await Promise.all(
    productHeads.map(async (head) => {
      const varResult = await ddb.send(
        new QueryCommand({
          TableName: TABLE_PRODUCTS,
          KeyConditionExpression: "PK = :pk AND begins_with(SK, :varPrefix)",
          ExpressionAttributeValues: {
            ":pk": head.PK,
            ":varPrefix": "VARIATION#",
          },
        })
      );

      const variacoes = (varResult.Items || []).map((v) => {
        const estoque       = Number(v.estoque ?? 0);
        const custoUnitario = Number(v.custoUnitario ?? 0);
        const precoVenda    = Number(v.precoVenda ?? v.preco ?? 0);
        const custoTotal    = custoUnitario * estoque;
        const vendaTotal    = precoVenda * estoque;
        const margemPercent =
          precoVenda > 0
            ? (((precoVenda - custoUnitario) / precoVenda) * 100).toFixed(1)
            : "0.0";

        // Build human-readable label e.g. "Azul / M"
        const tamanhoArr = Array.isArray(v.tamanhos)
          ? v.tamanhos
          : Array.isArray(v.tamanho)
          ? v.tamanho
          : v.tamanho
          ? String(v.tamanho).split(",").map((s) => s.trim())
          : ["Único"];
        const variationLabel = [v.cor, tamanhoArr.join("/")]
          .filter(Boolean)
          .join(" / ");

        return {
          variationId:    v.variationId,
          productId:      head.id,
          cor:            v.cor || "",
          tamanho:        tamanhoArr,
          variationLabel,
          sku:            v.sku || "",
          estoque,
          custoUnitario,
          precoVenda,
          custoTotal:     Number(fmtBRL(custoTotal)),
          vendaTotal:     Number(fmtBRL(vendaTotal)),
          margemPercent:  Number(margemPercent),
          ativo:          v.ativo !== false, // default true if field absent
        };
      });

      const estoqueTotal       = variacoes.reduce((s, v) => s + v.estoque, 0);
      const custoTotalProduto  = variacoes.reduce((s, v) => s + v.custoTotal, 0);
      const vendaTotalProduto  = variacoes.reduce((s, v) => s + v.vendaTotal, 0);

      return {
        productId:          head.id,
        nome:               head.nome || "",
        categoria:          head.categoria || "",
        ativo:              Boolean(head.ativo),
        variacoes,
        estoqueTotal,
        custoTotalProduto:  Number(fmtBRL(custoTotalProduto)),
        vendaTotalProduto:  Number(fmtBRL(vendaTotalProduto)),
      };
    })
  );

  // 3. Build summary
  const allVars = products.flatMap((p) => p.variacoes);
  const summary = {
    totalSkus:            allVars.length,
    totalUnidades:        allVars.reduce((s, v) => s + v.estoque, 0),
    valorEstoqueCusto:    Number(fmtBRL(allVars.reduce((s, v) => s + v.custoTotal, 0))),
    valorEstoqueVenda:    Number(fmtBRL(allVars.reduce((s, v) => s + v.vendaTotal, 0))),
    produtosEstoqueBaixo: allVars.filter((v) => v.estoque <= 3).length,
  };

  return resp(200, { success: true, data: products, summary });
}

// ─── HANDLER: PUT /api/admin/inventory/{productId}/variation/{variationId}/cost
async function updateCostHandler(event) {
  const authErr = requireAuth(event);
  if (authErr) return authErr;

  const { path } = getRoute(event);
  // Extract productId and variationId from path
  // Pattern: /api/admin/inventory/{productId}/variation/{variationId}/cost
  const match = path.match(
    /\/api\/admin\/inventory\/([^/]+)\/variation\/([^/]+)\/cost/
  );
  if (!match) return resp(400, { message: "Path inválido" });
  const [, productId, variationId] = match;

  const body = parseBody(event);
  const custoUnitario = Number(body.custoUnitario);

  if (!custoUnitario || custoUnitario <= 0 || !isFinite(custoUnitario)) {
    return resp(400, { message: "custoUnitario deve ser um número positivo." });
  }

  try {
    const result = await ddb.send(
      new UpdateCommand({
        TableName: TABLE_PRODUCTS,
        Key: { PK: `PRODUCT#${productId}`, SK: `VARIATION#${variationId}` },
        UpdateExpression: "SET custoUnitario = :cost, updatedAt = :now",
        ConditionExpression: "attribute_exists(PK)",
        ExpressionAttributeValues: {
          ":cost": custoUnitario,
          ":now": now(),
        },
        ReturnValues: "ALL_NEW",
      })
    );
    return resp(200, { success: true, item: result.Attributes });
  } catch (e) {
    if (e.name === "ConditionalCheckFailedException") {
      return resp(404, { message: "Variação não encontrada." });
    }
    throw e;
  }
}

// ─── HANDLER: POST /api/admin/inventory/{productId}/variation/{variationId}/movement
async function createMovementHandler(event) {
  const authErr = requireAuth(event);
  if (authErr) return authErr;

  const sub = extractCognitoSub(event);
  const { path } = getRoute(event);

  const match = path.match(
    /\/api\/admin\/inventory\/([^/]+)\/variation\/([^/]+)\/movement/
  );
  if (!match) return resp(400, { message: "Path inválido" });
  const [, productId, variationId] = match;

  const body = parseBody(event);
  const { type, qty, reason, reasonNote } = body;

  // Validate
  if (!["entrada", "saida"].includes(type)) {
    return resp(400, { message: 'type deve ser "entrada" ou "saida".' });
  }
  const qtyNum = Number(qty);
  if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
    return resp(400, { message: "qty deve ser um inteiro positivo." });
  }
  const validReasons = ["reposicao", "devolucao", "ajuste", "perda", "outro"];
  if (!validReasons.includes(reason)) {
    return resp(400, {
      message: `reason deve ser um de: ${validReasons.join(", ")}.`,
    });
  }

  // 1. Get current variation to read estoque
  const varResult = await ddb.send(
    new GetCommand({
      TableName: TABLE_PRODUCTS,
      Key: { PK: `PRODUCT#${productId}`, SK: `VARIATION#${variationId}` },
    })
  );
  if (!varResult.Item) {
    return resp(404, { message: "Variação não encontrada." });
  }

  const variation = varResult.Item;
  const estoqueBefore = Number(variation.estoque ?? 0);
  const estoqueAfter =
    type === "entrada" ? estoqueBefore + qtyNum : estoqueBefore - qtyNum;

  if (estoqueAfter < 0) {
    return resp(400, {
      message: `Estoque insuficiente. Estoque atual: ${estoqueBefore}, solicitado: ${qtyNum}.`,
      estoqueBefore,
    });
  }

  // Build movement item
  const movementId  = randomUUID();
  const createdAt   = now();
  const productName = variation.productName || "";
  const tamanhoArr  = Array.isArray(variation.tamanhos)
    ? variation.tamanhos
    : Array.isArray(variation.tamanho)
    ? variation.tamanho
    : variation.tamanho
    ? String(variation.tamanho).split(",").map((s) => s.trim())
    : ["Único"];
  const variationLabel = [variation.cor, tamanhoArr.join("/")]
    .filter(Boolean)
    .join(" / ");

  const movementItem = {
    PK:             `VARIATION#${variationId}`,
    SK:             `MOVEMENT#${createdAt}#${movementId}`,
    movementId,
    productId,
    variationId,
    productName,
    variationLabel,
    type,
    qty:            qtyNum,
    reason,
    ...(reasonNote ? { reasonNote: String(reasonNote).trim() } : {}),
    estoqueBefore,
    estoqueAfter,
    operatorSub:    sub,
    createdAt,
  };

  // 2. TransactWrite: update estoque + insert movement atomically
  try {
    await ddb.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Update: {
              TableName: TABLE_PRODUCTS,
              Key: { PK: `PRODUCT#${productId}`, SK: `VARIATION#${variationId}` },
              UpdateExpression: "SET estoque = :estoqueAfter, updatedAt = :now",
              ConditionExpression: "estoque = :estoqueBefore",
              ExpressionAttributeValues: {
                ":estoqueAfter":  estoqueAfter,
                ":estoqueBefore": estoqueBefore,
                ":now":           createdAt,
              },
            },
          },
          {
            Put: {
              TableName: TABLE_MOVEMENTS,
              Item: movementItem,
            },
          },
        ],
      })
    );
  } catch (e) {
    if (
      e.name === "TransactionCanceledException" &&
      e.CancellationReasons?.some((r) => r.Code === "ConditionalCheckFailed")
    ) {
      return resp(409, {
        message:
          "Estoque foi alterado por outro usuário. Atualize e tente novamente.",
        code: "CONCURRENT_MODIFICATION",
      });
    }
    throw e;
  }

  return resp(201, {
    success: true,
    movement: movementItem,
    estoqueAfter,
  });
}

// ─── HANDLER: GET /api/admin/inventory/{productId}/variation/{variationId}/movements
async function listMovementsHandler(event) {
  const authErr = requireAuth(event);
  if (authErr) return authErr;

  const { path } = getRoute(event);
  const match = path.match(
    /\/api\/admin\/inventory\/([^/]+)\/variation\/([^/]+)\/movements/
  );
  if (!match) return resp(400, { message: "Path inválido" });
  const [, , variationId] = match;

  const qs    = event.queryStringParameters || {};
  const limit = Math.min(Number(qs.limit || 50), 100);

  const result = await ddb.send(
    new QueryCommand({
      TableName: TABLE_MOVEMENTS,
      KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)",
      ExpressionAttributeValues: {
        ":pk":     `VARIATION#${variationId}`,
        ":prefix": "MOVEMENT#",
      },
      ScanIndexForward: false, // newest first
      Limit: limit,
    })
  );

  return resp(200, {
    success: true,
    movements: result.Items || [],
  });
}

// ─── HANDLER: PATCH /api/admin/inventory/{productId}/variation/{variationId}/status
async function updateVariationStatusHandler(event) {
  const authErr = requireAuth(event);
  if (authErr) return authErr;

  const { path } = getRoute(event);
  const match = path.match(
    /\/api\/admin\/inventory\/([^/]+)\/variation\/([^/]+)\/status/
  );
  if (!match) return resp(400, { message: "Path inválido" });
  const [, productId, variationId] = match;

  const body = parseBody(event);
  if (typeof body.ativo !== "boolean") {
    return resp(400, { message: "ativo deve ser um boolean (true ou false)." });
  }

  try {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE_PRODUCTS,
        Key: { PK: `PRODUCT#${productId}`, SK: `VARIATION#${variationId}` },
        UpdateExpression: "SET ativo = :ativo, updatedAt = :now",
        ConditionExpression: "attribute_exists(PK)",
        ExpressionAttributeValues: {
          ":ativo": body.ativo,
          ":now":   now(),
        },
      })
    );
    return resp(200, { success: true, variationId, ativo: body.ativo });
  } catch (e) {
    if (e.name === "ConditionalCheckFailedException") {
      return resp(404, { message: "Variação não encontrada." });
    }
    throw e;
  }
}

// ─── MAIN ROUTER ──────────────────────────────────────────────────────────────
export const handler = async (event) => {
  _currentEvent = event;

  const { method, path } = getRoute(event);

  // CORS preflight
  if (method === "OPTIONS") return resp(200, { ok: true });

  try {
    // GET /api/admin/inventory  (exact match — list all)
    if (method === "GET" && path === "/api/admin/inventory") {
      return await listInventoryHandler(event);
    }

    // PUT /api/admin/inventory/{productId}/variation/{variationId}/cost
    if (method === "PUT" && /\/api\/admin\/inventory\/[^/]+\/variation\/[^/]+\/cost$/.test(path)) {
      return await updateCostHandler(event);
    }

    // POST /api/admin/inventory/{productId}/variation/{variationId}/movement
    if (method === "POST" && /\/api\/admin\/inventory\/[^/]+\/variation\/[^/]+\/movement$/.test(path)) {
      return await createMovementHandler(event);
    }

    // GET /api/admin/inventory/{productId}/variation/{variationId}/movements
    if (method === "GET" && /\/api\/admin\/inventory\/[^/]+\/variation\/[^/]+\/movements$/.test(path)) {
      return await listMovementsHandler(event);
    }

    // PATCH /api/admin/inventory/{productId}/variation/{variationId}/status
    if (method === "PATCH" && /\/api\/admin\/inventory\/[^/]+\/variation\/[^/]+\/status$/.test(path)) {
      return await updateVariationStatusHandler(event);
    }

    return resp(404, { message: "Rota não encontrada", method, path });
  } catch (err) {
    console.error("INTERNAL_ERROR", err);
    return resp(500, { message: "Erro interno do servidor." });
  }
};
