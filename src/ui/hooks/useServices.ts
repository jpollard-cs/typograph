import { useRef } from 'react'
import { LocalStorageGraphRepository } from '../../modules/diagram/infrastructure/repositories/LocalStorageGraphRepository'
import { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'
import { GraphDocumentMapper } from '../../modules/diagram/infrastructure/mappers/GraphDocumentMapper'
import { DEFAULT_DOC } from '../../core/graphSchema'

// Mock User Service (since we didn't fully port User domain yet, just UserId)
class LegacyUserServiceAdapter {
    async getCurrentUser() {
        return { id: 'user_local', name: 'Guest' }
    }
}

// Adapter for GraphService using new Repo
class LegacyGraphServiceAdapter {
    private repo = new LocalStorageGraphRepository()

    async listGraphs(userId: string) {
        const res = await this.repo.findByUserId(userId)
        if (res.isFailure()) return []

        return res.getValue().map(g => ({
            id: g.id.toString(),
            doc: GraphDocumentMapper.toDTO(g)
        }))
    }

    async createGraph(title: string, userId: string) {
        const res = GraphDocument.create({
            title,
            userId,
            id: 'current',
            configuration: DEFAULT_DOC.configuration
        })
        if (res.isFailure()) throw new Error(JSON.stringify(res.getError()))
        const doc = res.getValue()
        await this.repo.save(doc)
        return {
            id: doc.id.toString(),
            doc: GraphDocumentMapper.toDTO(doc)
        }
    }

    async updateGraphContent(id: string, doc: any) {
        const domainDoc = GraphDocumentMapper.toDomain(doc)
        await this.repo.save(domainDoc)
    }
}

export function useServices() {
    const userService = useRef(new LegacyUserServiceAdapter()).current
    const graphService = useRef(new LegacyGraphServiceAdapter()).current

    return { userService, graphService }
}
