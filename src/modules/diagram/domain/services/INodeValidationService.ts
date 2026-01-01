import { Node } from '../models/Node'
import { Result } from '../shared/Result'

/**
 * Interface for external node validation services.
 * Allows plugins to inject custom validation logic.
 */
export interface INodeValidationService {
  validateNode(node: Node): Result<void>
  validateNodeType(type: string): Result<void>
  validateDescription(description: string, type: string): Result<void>
}
