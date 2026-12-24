// Validates real API responses against contracts/openapi.yaml.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import Ajv2020 from 'ajv/dist/2020'
import addFormats from 'ajv-formats'
import { parse } from 'yaml'

type Operation = { responses?: Record<string, { content?: Record<string, { schema?: unknown }> }> }
type Contract = {
  paths: Record<string, Record<string, Operation>>
  components: { schemas: Record<string, unknown> }
}

const file = fileURLToPath(
  new URL(
    '../../../../specs/001-poop-tracker-toilet-finder/contracts/openapi.yaml',
    import.meta.url,
  ),
)
export const contract = parse(readFileSync(file, 'utf8')) as Contract

const ajv = new Ajv2020({ strict: false, allErrors: true })
addFormats(ajv)
ajv.addSchema({ $id: 'contract', components: contract.components })

/** The contract's path template for a real path, such as `/v1/locations/{id}` for `/v1/locations/abc`. */
export function operationFor(
  method: string,
  path: string,
): { template: string; operation: Operation } | null {
  const target = path.split('?')[0]!
  for (const [template, ops] of Object.entries(contract.paths)) {
    const pattern = new RegExp(`^${template.replace(/\{[^}]+\}/g, '[^/]+')}$`)
    const operation = ops[method.toLowerCase()]
    if (pattern.test(target) && operation) return { template, operation }
  }
  return null
}

/** Resolves `#/components/...` references against the contract and returns Ajv errors, or null if valid. */
export function violations(
  method: string,
  path: string,
  status: number,
  body: unknown,
): string[] | null {
  const found = operationFor(method, path)
  if (!found) return [`${method} ${path} is not in the contract`]
  const response = found.operation.responses?.[String(status)]
  if (!response) return [`${method} ${found.template} has no ${status} response in the contract`]
  const schema = response.content?.['application/json']?.schema
  if (!schema) return null
  const wrapped = JSON.parse(
    JSON.stringify(schema).replaceAll('"#/components/', '"contract#/components/'),
  )
  const validate = ajv.compile(wrapped)
  return validate(body)
    ? null
    : (validate.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message}`)
}
