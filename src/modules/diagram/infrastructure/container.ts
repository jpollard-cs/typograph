import { IGraphRepository } from '../domain/repositories/IGraphRepository';
import { LocalStorageGraphRepository } from './repositories/LocalStorageGraphRepository';

export class Container {
    private static instance: Container;
    private repositories: Map<string, any> = new Map();

    private constructor() { }

    static getInstance(): Container {
        if (!Container.instance) {
            Container.instance = new Container();
        }
        return Container.instance;
    }

    getGraphRepository(): IGraphRepository {
        if (!this.repositories.has('graph')) {
            // In future: check capability/flags to decide implementation
            this.repositories.set('graph', new LocalStorageGraphRepository());
        }
        return this.repositories.get('graph');
    }
}
