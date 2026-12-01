# Existing disposable synthetic source; heartbeat monitoring configured by the owning Admin.
POST {{baseUrl}}/api/payment/mobocom-pay/sms/{{sourceId}}/heartbeat
Content-Type: application/json
Authorization: Bearer {{sourceToken}}
Origin: {{baseUrl}}
{
  "version": 1,
  "sourceVersion": {{sourceVersion}},
  "configVersion": {{configVersion}},
  "sequence": 1,
  "sentAt": "{{sentAt}}"
}
HTTP 200
[Asserts]
jsonpath "$.data.received" == true
jsonpath "$.data.financialApproval" == false
jsonpath "$.data.duplicate" == false
[Captures]
firstReceipt: jsonpath "$.data.serverReceivedAt"

POST {{baseUrl}}/api/payment/mobocom-pay/sms/{{sourceId}}/heartbeat
Content-Type: application/json
Authorization: Bearer {{sourceToken}}
Origin: {{baseUrl}}
{
  "version": 1,
  "sourceVersion": {{sourceVersion}},
  "configVersion": {{configVersion}},
  "sequence": 1,
  "sentAt": "{{sentAt}}"
}
HTTP 200
[Asserts]
jsonpath "$.data.duplicate" == true
jsonpath "$.data.serverReceivedAt" == "{{firstReceipt}}"
jsonpath "$.data.financialApproval" == false

POST {{baseUrl}}/api/payment/mobocom-pay/sms/{{sourceId}}/heartbeat
Content-Type: application/json
Authorization: Bearer invalid
Origin: {{baseUrl}}
{"version":1,"sourceVersion":{{sourceVersion}},"configVersion":{{configVersion}},"sequence":2,"sentAt":"{{sentAt}}"}
HTTP 401
