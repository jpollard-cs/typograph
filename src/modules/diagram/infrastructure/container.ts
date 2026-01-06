import { LocalStorageGraphRepository } from './repositories/LocalStorageGraphRepository'
import { CollaborativeDiagramService } from '../application/services/CollaborativeDiagramService'
import { DiagramService } from '../application/services/DiagramService'
import { IGraphRepository } from '../domain/repositories/IGraphRepository'

/** Union type for diagram services */
export type IDiagramService = DiagramService | CollaborativeDiagramService

export class Container {
  private static instance: Container
  private repositories: Map<string, IGraphRepository> = new Map()
  private services: Map<string, IDiagramService> = new Map()

  private constructor() {}

  static getInstance(): Container {
    if (!Container.instance) {
      Container.instance = new Container()
    }
    return Container.instance
  }

  getGraphRepository(): IGraphRepository {
    if (!this.repositories.has('graph')) {
      // In future: check capability/flags to decide implementation
      this.repositories.set('graph', new LocalStorageGraphRepository())
    }
    return this.repositories.get('graph')!
  }

  /**
   * Get or create the diagram service
   * Note: The service must be initialized with a document before use
   */
  getDiagramService(): IDiagramService | null {
    return this.services.get('diagram') || null
  }

  /**
   * Set the diagram service with an initial document
   */
  setDiagramService(service: IDiagramService): void {
    this.services.set('diagram', service)
  }
}
