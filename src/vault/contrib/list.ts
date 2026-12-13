import type { DomainContribution } from '@/vault/contrib'
import { readingsContribution } from './readings'

// The domain part of every module, for every index (the worker on the web, the page on the
// desktop, the MCP server): a module with a part of its own in the index adds one line here.
export const DOMAIN_CONTRIBUTIONS: readonly DomainContribution[] = [readingsContribution]
