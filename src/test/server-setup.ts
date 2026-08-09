// Server test setup - provide browser-like globals for Node.js environment

// Mock localStorage for Node.js
class LocalStorageMock {
  private store: Record<string, string> = {};

  clear() {
    this.store = {};
  }

  getItem(key: string): string | null {
    return this.store[key] || null;
  }

  setItem(key: string, value: string) {
    this.store[key] = value;
  }

  removeItem(key: string) {
    delete this.store[key];
  }

  key(index: number): string | null {
    const keys = Object.keys(this.store);
    return keys[index] || null;
  }

  get length(): number {
    return Object.keys(this.store).length;
  }
}

(global as { localStorage?: LocalStorageMock }).localStorage = new LocalStorageMock();

// Mock window object
(global as { window?: { location: { origin: string; href: string } } }).window = {
  location: {
    origin: 'http://localhost:3000',
    href: 'http://localhost:3000',
  },
};

// Mock environment variables
process.env.CLIENT_URL = 'http://localhost:3000';
process.env.SOCKET_CORS_ORIGIN = 'http://localhost:3000';
process.env.NODE_ENV = 'test';
