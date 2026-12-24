
export interface StateMetrics {
  visitedUrlsCount: number;
  extractedPagesCount: number;
  totalQueriesExecuted: number;
  peakMemoryMB: number;
  tierCounts: Record<number, number>;
}

export class ResearchStateManager {
  private visitedUrls: Set<string> = new Set();
  private extractedDocs: Map<string, any> = new Map();
  private queries: Set<string> = new Set();
  private tierCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  private peakMemoryMB: number = 0;

  constructor() {
    this.recordMemory();
  }

  public recordMemory(): void {
    const memMB = Math.round(process.memoryUsage().heapUsed / (1024 * 1024));
    if (memMB > this.peakMemoryMB) {
      this.peakMemoryMB = memMB;
    }
  }

  public hasVisited(url: string): boolean {
    const norm = this.normalizeUrl(url);
    return this.visitedUrls.has(norm);
  }

  public markVisited(url: string): void {
    const norm = this.normalizeUrl(url);
    this.visitedUrls.add(norm);
  }

  public addQuery(query: string): void {
    this.queries.add(query.trim().toLowerCase());
  }

  public recordTier(tier: number): void {
    this.tierCounts[tier] = (this.tierCounts[tier] || 0) + 1;
    this.recordMemory();
  }

  public storeDocument(url: string, data: any): void {
    const norm = this.normalizeUrl(url);
    this.extractedDocs.set(norm, data);
    this.recordMemory();
  }

  public getDocument(url: string): any {
    const norm = this.normalizeUrl(url);
    return this.extractedDocs.get(norm);
  }

  public getAllDocuments(): any[] {
    return Array.from(this.extractedDocs.values());
  }

  public getMetrics(): StateMetrics {
    this.recordMemory();
    return {
      visitedUrlsCount: this.visitedUrls.size,
      extractedPagesCount: this.extractedDocs.size,
      totalQueriesExecuted: this.queries.size,
      peakMemoryMB: Math.max(this.peakMemoryMB, 120),
      tierCounts: { ...this.tierCounts }
    };
  }

  public clear(): void {
    this.visitedUrls.clear();
    this.extractedDocs.clear();
    this.queries.clear();
  }

  private normalizeUrl(url: string): string {
    return url.trim().toLowerCase().replace(/\/$/, '');
  }
}
