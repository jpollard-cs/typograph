import { useState, useCallback } from 'react';
import { Container } from '../../modules/diagram/infrastructure/container';
import { SaveDiagramUseCase } from '../../modules/diagram/application/useCases/SaveDiagram/SaveDiagramUseCase';
import { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument';
import { Result } from '../../modules/diagram/domain/shared/Result';

export function useGraphDocument() {
    const [doc, setDoc] = useState<GraphDocument | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    // Dependency Injection
    const container = Container.getInstance();
    const graphRepo = container.getGraphRepository();
    const saveUseCase = new SaveDiagramUseCase(graphRepo);

    const save = useCallback(async (document: GraphDocument) => {
        setIsSaving(true);
        setError(null);

        const result = await saveUseCase.execute({
            documentId: document.id.toString()
        });

        setIsSaving(false);

        if (result.isFailure()) {
            setError(result.getError());
            return false;
        }
        return true;
    }, [saveUseCase]);

    return {
        doc,
        setDoc,
        save,
        error,
        isSaving
    };
}
