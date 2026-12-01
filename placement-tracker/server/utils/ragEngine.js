const crypto = require('crypto');

const LOCAL_EMBEDDING_DIMS = 128;

/**
 * Semantic concept clusters used to map synonymous technologies and domain
 * concepts into shared vector dimensions for reliable local embeddings.
 */
const SEMANTIC_CONCEPT_CLUSTERS = [
  { key: 'nosql_dynamodb', terms: ['dynamodb', 'cassandra', 'nosql', 'partition key', 'sort key', 'gsi', 'lsi', 'key-value', 'wide column', 'mongodb'] },
  { key: 'sql_rdbms', terms: ['mysql', 'postgresql', 'postgres', 'sql', 'rdbms', 'acid', 'joins', 'normalization', 'indexing', 'b-tree', 'oracle'] },
  { key: 'distributed_caching', terms: ['redis', 'memcached', 'caching', 'distributed cache', 'lru', 'write-through', 'cache-aside', 'ttl', 'in-memory'] },
  { key: 'message_queues', terms: ['kafka', 'rabbitmq', 'sqs', 'sns', 'message queue', 'pub/sub', 'event-driven', 'streaming', 'dead letter queue'] },
  { key: 'cloud_aws', terms: ['aws', 'ec2', 's3', 'lambda', 'iam', 'vpc', 'cloudwatch', 'cloudformation', 'ecs', 'eks', 'serverless'] },
  { key: 'cloud_azure_gcp', terms: ['azure', 'gcp', 'google cloud', 'cloud functions', 'app engine', 'cloud run', 'spanner', 'bigquery'] },
  { key: 'containers_k8s', terms: ['docker', 'kubernetes', 'k8s', 'containers', 'helm', 'pods', 'orchestration', 'ci/cd', 'jenkins', 'github actions'] },
  { key: 'system_design', terms: ['system design', 'high-level design', 'hld', 'lld', 'scalability', 'load balancer', 'consistent hashing', 'sharding', 'replication', 'cap theorem'] },
  { key: 'microservices', terms: ['microservices', 'api gateway', 'grpc', 'rest api', 'rate limiting', 'circuit breaker', 'service discovery', 'distributed'] },
  { key: 'backend_node', terms: ['node', 'nodejs', 'express', 'javascript', 'typescript', 'event loop', 'middleware', 'jwt', 'oauth'] },
  { key: 'backend_java', terms: ['java', 'spring', 'spring boot', 'hibernate', 'jvm', 'multithreading', 'concurrency', 'collections'] },
  { key: 'backend_python', terms: ['python', 'django', 'flask', 'fastapi', 'asyncio', 'pandas', 'numpy'] },
  { key: 'frontend_react', terms: ['react', 'reactjs', 'next.js', 'redux', 'hooks', 'virtual dom', 'html', 'css', 'tailwind', 'bootstrap'] },
  { key: 'dsa_algorithms', terms: ['dsa', 'algorithms', 'data structures', 'dynamic programming', 'dp', 'graphs', 'bfs', 'dfs', 'trees', 'trie', 'heap', 'sliding window', 'binary search'] },
  { key: 'testing_qa', terms: ['unit test', 'integration test', 'jest', 'mocha', 'cypress', 'tdd', 'automated testing', 'playwright'] },
  { key: 'ai_rag', terms: ['rag', 'vector', 'embeddings', 'llm', 'langchain', 'semantic search', 'cosine similarity', 'openai', 'gemini', 'transformers'] },
  { key: 'security', terms: ['security', 'owasp', 'xss', 'csrf', 'sql injection', 'bcrypt', 'encryption', 'rbac', 'authentication'] },
  { key: 'os_networking', terms: ['operating system', 'deadlock', 'mutex', 'semaphore', 'tcp', 'udp', 'http', 'dns', 'tls', 'virtual memory'] },
];

/**
 * Playbook mapping missing JD skills to likely resume alternatives and
 * high-yield Round 1 interview concepts.
 */
const SKILL_GAP_PLAYBOOK = [
  {
    skill: 'DynamoDB',
    patterns: ['dynamodb', 'single-table', 'nosql'],
    alternatives: ['mysql', 'postgresql', 'postgres', 'sql', 'sqlite', 'oracle', 'mongodb'],
    topConcepts: [
      'Partition Keys vs Composite Sort Keys (avoiding Hot Partitions)',
      'Global Secondary Indexes (GSI) vs Local Secondary Indexes (LSI) & Eventual Consistency',
      'Single-Table Design Patterns, Capacity Units (RCU/WCU) & DynamoDB Streams',
    ],
    whyImportant: 'High-throughput cloud services rely on horizontal partitioning and predictable single-digit millisecond latency rather than relational joins.',
  },
  {
    skill: 'Distributed Caching (Redis)',
    patterns: ['distributed caching', 'redis', 'memcached', 'cache invalidation', 'caching'],
    alternatives: ['in-memory', 'session', 'local storage', 'mysql', 'mongodb'],
    topConcepts: [
      'Caching Strategies: Cache-Aside vs Write-Through vs Write-Back',
      'Eviction Policies (LRU, LFU) & Handling Cache Stampede / Thundering Herd',
      'Redis Data Structures, Consistent Hashing & Sentinel/Cluster Replication',
    ],
    whyImportant: 'Caching slashes read database load by 80-90% and is a staple Round 1 follow-up in backend & system design interviews.',
  },
  {
    skill: 'Kafka / Event Streaming',
    patterns: ['kafka', 'message queue', 'rabbitmq', 'sqs', 'event-driven', 'pub/sub'],
    alternatives: ['rest api', 'webhooks', 'cron', 'polling', 'http'],
    topConcepts: [
      'Topics, Partitions, Consumer Groups & Offset Management',
      'At-Least-Once vs Exactly-Once Delivery & Idempotent Consumers',
      'Handling Backpressure, Dead Letter Queues (DLQ) & Ordering Guarantees',
    ],
    whyImportant: 'Decouples synchronous bottlenecks into resilient asynchronous event pipelines at scale.',
  },
  {
    skill: 'System Design & Scalability',
    patterns: ['system design', 'scalability', 'sharding', 'consistent hashing', 'load balancing', 'high-level design'],
    alternatives: ['mvc', 'crud', 'monolith', 'rest'],
    topConcepts: [
      'CAP Theorem, PACELC & Choosing Between Strong vs Eventual Consistency',
      'Consistent Hashing, Horizontal Sharding & Read Replicas',
      'Rate Limiting Algorithms (Token Bucket, Sliding Window) & Load Balancer L4 vs L7',
    ],
    whyImportant: 'Tests architectural reasoning for handling millions of concurrent users without single points of failure.',
  },
  {
    skill: 'Docker & Kubernetes',
    patterns: ['kubernetes', 'k8s', 'docker', 'containers', 'helm', 'containerization'],
    alternatives: ['localhost', 'heroku', 'pm2', 'vm', 'ec2'],
    topConcepts: [
      'Docker Image Layers, Multi-Stage Builds & Container Networking',
      'Kubernetes Pods, Deployments, Services & Horizontal Pod Autoscaler (HPA)',
      'Liveness vs Readiness Probes & Zero-Downtime Rolling Updates',
    ],
    whyImportant: 'Modern engineering teams ship microservices inside reproducible containers orchestrated across clusters.',
  },
  {
    skill: 'AWS Cloud Architecture',
    patterns: ['aws', 'lambda', 's3', 'ec2', 'eks', 'serverless', 'cloudformation'],
    alternatives: ['render', 'vercel', 'netlify', 'firebase', 'local server'],
    topConcepts: [
      'IAM Least-Privilege Policies, VPC Subnets, Security Groups & NAT Gateways',
      'Compute Tradeoffs: EC2 vs ECS/EKS Containers vs Serverless AWS Lambda Cold Starts',
      'S3 Durability Classes, Pre-Signed URLs & CloudFront CDN Edge Caching',
    ],
    whyImportant: 'Evaluates production readiness for cloud-native deployments, IAM security, and cost/latency tradeoffs.',
  },
  {
    skill: 'Microservices Architecture',
    patterns: ['microservices', 'grpc', 'circuit breaker', 'api gateway', 'distributed transactions'],
    alternatives: ['monolith', 'express', 'mvc', 'django'],
    topConcepts: [
      'Saga Pattern (Choreography vs Orchestration) vs Two-Phase Commit (2PC)',
      'Circuit Breaker, Retries with Exponential Backoff & Idempotency Keys',
      'API Gateway Routing, Service Discovery & Distributed Tracing',
    ],
    whyImportant: 'Separates toy CRUD projects from fault-tolerant distributed backends.',
  },
  {
    skill: 'TypeScript',
    patterns: ['typescript', 'ts', 'static typing'],
    alternatives: ['javascript', 'es6', 'js'],
    topConcepts: [
      'Structural Typing, Discriminated Unions & Type Narrowing',
      'Generics, Utility Types (Partial, Pick, Omit, Record) & Strict Null Checks',
      'Sharing Type Contracts Between Frontend & Node/Express Backends',
    ],
    whyImportant: 'Reduces runtime regressions in large collaborative engineering codebases.',
  },
  {
    skill: 'Graph & DP Algorithms',
    patterns: ['graphs', 'dynamic programming', 'dp', 'trie', 'dijkstra', 'topological sort'],
    alternatives: ['arrays', 'strings', 'sorting', 'linked list'],
    topConcepts: [
      'BFS Shortest Path, Topological Sort (Kahn Algorithm) & Union-Find (DSU)',
      '1D/2D Dynamic Programming State Transitions & Memoization vs Tabulation',
      'Sliding Window, Monotonic Stack & Prefix-Sum Optimization Patterns',
    ],
    whyImportant: 'Core filter in Round 1 online coding assessments at product-based MNCs.',
  },
  {
    skill: 'CI/CD & Automated Testing',
    patterns: ['ci/cd', 'github actions', 'jenkins', 'automated testing', 'unit testing', 'tdd'],
    alternatives: ['manual testing', 'postman'],
    topConcepts: [
      'Test Pyramid: Unit vs Integration (In-Memory DB) vs End-to-End Tests',
      'Mocking External Services, Code Coverage & Regression Guards',
      'Automated Build-Test-Deploy Pipelines with Environment Secret Isolation',
    ],
    whyImportant: 'Demonstrates engineering discipline beyond happy-path coding.',
  },
  {
    skill: 'Concurrency & Locking',
    patterns: ['concurrency', 'race condition', 'optimistic locking', 'atomic', 'multithreading', 'mutex'],
    alternatives: ['async/await', 'promises', 'single thread'],
    topConcepts: [
      'Optimistic Concurrency Control (__v / CAS) vs Pessimistic Row Locks',
      'Deadlock Prevention, Mutexes, Semaphores & Thread Pools',
      'Atomic Database Increments & Preventing TOCTOU Double-Booking Bugs',
    ],
    whyImportant: 'Frequently probed on resumes mentioning high-concurrency booking or payment flows.',
  },
];

/**
 * Curated RAG knowledge base chunks seeded automatically into MongoDB VectorKnowledge.
 */
const DEFAULT_RAG_KNOWLEDGE = [
  {
    docId: 'guide-amazon-dynamodb-cache',
    sourceType: 'concept_guide',
    companyName: 'Amazon',
    title: 'Amazon AWS Backend & Storage Architecture (DynamoDB + ElastiCache)',
    content: 'Amazon SDE interviews heavily test NoSQL scalability with DynamoDB and distributed caching with ElastiCache (Redis). Candidates transitioning from MySQL must explain Partition Key selection to avoid hot partitions, Global Secondary Indexes (GSI), single-table design, write-through vs cache-aside caching, TTL expiration, and Amazon Leadership Principles like Ownership and Dive Deep.',
    tags: ['Amazon', 'AWS', 'DynamoDB', 'Redis', 'Distributed Caching', 'System Design'],
    metadata: { round: 'Technical Round 1 & System Design', topic: 'Distributed Storage', difficulty: 'Hard', role: 'SDE-1' },
  },
  {
    docId: 'guide-amazon-dsa-rounds',
    sourceType: 'concept_guide',
    companyName: 'Amazon',
    title: 'Amazon SDE Coding Patterns & Leadership Principles',
    content: 'Amazon coding rounds emphasize Trees, Graph BFS/DFS, LRU Cache implementation (HashMap + Doubly Linked List), Sliding Window, Top K Frequent Elements using Heaps, and Number of Islands. Every technical round includes 10-15 minutes of Leadership Principles behavioral probing using the STAR framework with quantifiable metrics.',
    tags: ['Amazon', 'DSA', 'LRU Cache', 'Graphs', 'Heaps', 'Leadership Principles'],
    metadata: { round: 'Online Assessment & Technical Round 1', topic: 'DSA & Behavioral', difficulty: 'Medium', role: 'SDE' },
  },
  {
    docId: 'guide-google-distributed-dsa',
    sourceType: 'concept_guide',
    companyName: 'Google',
    title: 'Google SWE Algorithm Depth & Distributed Systems',
    content: 'Google technical interviews prioritize clean optimal code, edge-case handling, and advanced DSA including Graph shortest paths (Dijkstra, BFS), Union-Find, Dynamic Programming on Trees/Strings, Tries for autocomplete, and Interval scheduling. For SRE/Backend roles, expect rate limiting, consistent hashing, and map-reduce fundamentals.',
    tags: ['Google', 'DSA', 'Graphs', 'DP', 'Trie', 'System Design'],
    metadata: { round: 'Technical Screening & Onsite', topic: 'Algorithms', difficulty: 'Hard', role: 'SWE / SRE' },
  },
  {
    docId: 'guide-microsoft-concurrency-design',
    sourceType: 'concept_guide',
    companyName: 'Microsoft',
    title: 'Microsoft Full-Stack, LLD & Concurrency Focus',
    content: 'Microsoft interviews blend DSA (Trees, Linked Lists, DP, Matrix traversal) with Low-Level Design (OOP, SOLID principles, Design Patterns like Singleton, Factory, Strategy) and concurrency primitives (Mutex, Semaphores, Producer-Consumer, thread-safe queues) alongside Azure cloud concepts and clean API design.',
    tags: ['Microsoft', 'LLD', 'Concurrency', 'OOP', 'Azure', 'DSA'],
    metadata: { round: 'Technical Round 1 & 2', topic: 'LLD & DSA', difficulty: 'Medium', role: 'Software Engineer' },
  },
  {
    docId: 'guide-fintech-idempotency-acid',
    sourceType: 'concept_guide',
    companyName: 'PhonePe',
    title: 'FinTech Backend: Idempotency, ACID Transactions & Payment Locks',
    content: 'FinTech companies like PhonePe and Razorpay test strict correctness: Idempotency keys to prevent double payments on network retries, ACID database properties, Serializable vs Read Committed isolation levels, Optimistic vs Pessimistic locking, Webhook verification, and asynchronous Kafka settlement pipelines.',
    tags: ['PhonePe', 'Razorpay', 'Idempotency', 'ACID', 'Kafka', 'Concurrency'],
    metadata: { round: 'Backend Architecture Round', topic: 'Payments & ACID', difficulty: 'Hard', role: 'Backend Engineer' },
  },
  {
    docId: 'guide-hyperlocal-swiggy-geo',
    sourceType: 'concept_guide',
    companyName: 'Swiggy',
    title: 'Hyperlocal Systems: Geospatial Indexing, Order State Machines & Kafka',
    content: 'Swiggy and food-tech startups focus on real-time location tracking using Geohashing / QuadTrees, Redis Geo commands, high-throughput event streaming with Kafka, order state-machine transitions, and flash-sale concurrency throttling via Token Bucket rate limiters.',
    tags: ['Swiggy', 'Redis', 'Kafka', 'Rate Limiting', 'System Design'],
    metadata: { round: 'System Design & Machine Coding', topic: 'Real-Time Systems', difficulty: 'Medium', role: 'SDE-1' },
  },
  {
    docId: 'guide-service-tcs-fundamentals',
    sourceType: 'concept_guide',
    companyName: 'TCS',
    title: 'Enterprise IT & Service Companies: Core CS, SQL & OOPs',
    content: 'TCS, Infosys, Wipro, and Accenture technical rounds focus on strong Core CS fundamentals: OOPs (Polymorphism, Abstraction, Inheritance), SQL Joins & Normalization (1NF to BCNF), ACID properties, Process vs Thread, HTTP methods, and clean Array/String/Recursion coding problems.',
    tags: ['TCS', 'Infosys', 'Wipro', 'SQL', 'OOPs', 'Core CS'],
    metadata: { round: 'Technical Interview', topic: 'Core CS & SQL', difficulty: 'Easy', role: 'Systems Engineer' },
  },
  {
    docId: 'guide-genai-rag-systems',
    sourceType: 'concept_guide',
    companyName: 'General',
    title: 'Modern GenAI & RAG Architecture Concepts',
    content: 'Modern AI-enabled roles evaluate Retrieval-Augmented Generation (RAG): document chunking with overlap, generating dense vector embeddings, storing vectors in MongoDB Vector Search or vector stores, ranking via cosine similarity, mitigating LLM hallucinations via context grounding, and handling rate limits.',
    tags: ['RAG', 'Vector Embeddings', 'Cosine Similarity', 'LLM', 'MongoDB'],
    metadata: { round: 'AI / Applied ML Round', topic: 'GenAI & RAG', difficulty: 'Medium', role: 'AI / Full Stack Engineer' },
  },
];

const clamp = (val, min, max) => Math.min(max, Math.max(min, val));

/**
 * Splits a document into meaningful overlapping chunks. If common resume headers
 * are present, attempts section-aware splitting first.
 */
function chunkText(text = '', maxChars = 420, overlap = 60) {
  const clean = String(text || '').replace(/\r\n/g, '\n').trim();
  if (!clean) return [];

  const sectionRegex = /^(summary|objective|skills|technical skills|experience|work experience|projects|education|certifications|achievements)\b[:\s-]*/im;
  const lines = clean.split('\n');
  const sections = [];
  let currentSection = 'Overview';
  let buffer = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.length <= 40 && sectionRegex.test(trimmed)) {
      if (buffer.length > 0) {
        sections.push({ section: currentSection, text: buffer.join(' ') });
        buffer = [];
      }
      currentSection = trimmed.replace(/[:\-]+$/, '').trim();
    } else {
      buffer.push(trimmed);
    }
  }
  if (buffer.length > 0) {
    sections.push({ section: currentSection, text: buffer.join(' ') });
  }

  const chunks = [];
  for (const sec of sections) {
    if (sec.text.length <= maxChars) {
      chunks.push(sec);
      continue;
    }
    let start = 0;
    let part = 1;
    while (start < sec.text.length) {
      const end = Math.min(start + maxChars, sec.text.length);
      chunks.push({
        section: `${sec.section} (Part ${part++})`,
        text: sec.text.slice(start, end).trim(),
      });
      if (end >= sec.text.length) break;
      start = Math.max(0, end - overlap);
    }
  }

  return chunks;
}

/**
 * Deterministic L2-normalized semantic vector encoder.
 * First 32 dimensions capture curated technical concept clusters (so synonyms like
 * "RDBMS"/"MySQL" or "Redis"/"Distributed Caching" align strongly); remaining dimensions
 * use feature hashing over unigrams and bigrams.
 */
function computeLocalSemanticEmbedding(text = '', dims = LOCAL_EMBEDDING_DIMS) {
  const vec = new Array(dims).fill(0);
  const normalized = String(text || '').toLowerCase();
  if (!normalized.trim()) return vec;

  // 1. Semantic domain cluster activation (dims 0..31)
  SEMANTIC_CONCEPT_CLUSTERS.forEach((cluster, idx) => {
    if (idx >= 32) return;
    let hits = 0;
    for (const term of cluster.terms) {
      if (normalized.includes(term)) hits += 1;
    }
    if (hits > 0) {
      vec[idx] += 2.2 + Math.min(hits, 4) * 0.65;
    }
  });

  // 2. Token + Bigram Feature Hashing (dims 32..dims-1)
  const tokens = normalized
    .replace(/[^a-z0-9+#.\s-]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length >= 2);

  const hashBucketCount = dims - 32;
  const addFeature = (token, weight) => {
    const digest = crypto.createHash('md5').update(token).digest();
    const bucket = 32 + (digest.readUInt16BE(0) % hashBucketCount);
    const sign = (digest[2] & 1) === 0 ? 1 : -1;
    vec[bucket] += sign * weight;
  };

  for (let i = 0; i < tokens.length; i++) {
    addFeature(tokens[i], 1.0);
    if (i < tokens.length - 1) {
      addFeature(`${tokens[i]}_${tokens[i + 1]}`, 1.35);
    }
  }

  // L2 Normalize
  let normSq = 0;
  for (let i = 0; i < vec.length; i++) normSq += vec[i] * vec[i];
  const norm = Math.sqrt(normSq);
  if (norm === 0) return vec;
  return vec.map(v => Number((v / norm).toFixed(6)));
}

/**
 * Generates dense vector embedding using Gemini `text-embedding-004` when available,
 * with clean fallback to the deterministic Semantic Concept Vectorizer.
 */
async function generateEmbedding(text = '', genAI = null) {
  const trimmed = String(text || '').trim().slice(0, 8000);
  if (!trimmed) {
    return {
      vector: new Array(LOCAL_EMBEDDING_DIMS).fill(0),
      model: 'local-semantic-hash-v1',
      dimensions: LOCAL_EMBEDDING_DIMS,
    };
  }

  if (genAI && process.env.GEMINI_API_KEY) {
    try {
      const embedModel = genAI.getGenerativeModel({ model: 'text-embedding-004' });
      const res = await embedModel.embedContent(trimmed);
      const values = res?.embedding?.values;
      if (Array.isArray(values) && values.length > 0) {
        return {
          vector: values,
          model: 'gemini-text-embedding-004',
          dimensions: values.length,
        };
      }
    } catch {
      // Fall back silently to local semantic concept vector engine
    }
  }

  const localVec = computeLocalSemanticEmbedding(trimmed);
  return {
    vector: localVec,
    model: 'local-semantic-hash-v1',
    dimensions: localVec.length,
  };
}

/**
 * Computes Cosine Similarity between two vectors in [0, 1].
 */
function cosineSimilarity(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length === 0 || vecA.length !== vecB.length) {
    return 0;
  }
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    magA += vecA[i] * vecA[i];
    magB += vecB[i] * vecB[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  if (!denom) return 0;
  return clamp(dot / denom, 0, 1);
}

/**
 * Builds a MongoDB Atlas Vector Search ($vectorSearch) aggregation stage
 * for production clusters configured with a `vector_index` on VectorKnowledge.
 */
function buildAtlasVectorSearchPipeline(queryVector, limit = 6, numCandidates = 40, companyName = '') {
  const vectorStage = {
    $vectorSearch: {
      index: 'vector_index',
      path: 'embedding',
      queryVector,
      numCandidates,
      limit,
    },
  };
  if (companyName) {
    vectorStage.$vectorSearch.filter = {
      companyName: { $in: [companyName, 'General'] },
    };
  }
  return [
    vectorStage,
    {
      $project: {
        docId: 1,
        sourceType: 1,
        companyName: 1,
        title: 1,
        content: 1,
        tags: 1,
        metadata: 1,
        score: { $meta: 'vectorSearchScore' },
      },
    },
  ];
}

/**
 * Syncs Company JDs, PrepQuestions, Interview experiences, and curated concept guides
 * into the MongoDB VectorKnowledge collection.
 */
async function syncKnowledgeBaseToMongo({ Company, PrepQuestion, Interview, VectorKnowledge, genAI = null }) {
  const candidates = [...DEFAULT_RAG_KNOWLEDGE];

  if (Company) {
    const companies = await Company.find({}).lean();
    for (const c of companies) {
      const jdText = c.jobDescription || c.description || '';
      const combined = `Company: ${c.name}. Industry: ${c.industry || 'IT'}. Roles: ${(c.roles || []).join(', ')}. Package: ${c.packageRange?.min || '?'}-${c.packageRange?.max || '?'} LPA. Min CGPA: ${c.eligibilityCriteria?.minCGPA ?? 6}. Branches: ${(c.eligibilityCriteria?.branches || []).join(', ') || 'All'}. Job Description: ${jdText}`;
      candidates.push({
        docId: `company-${c._id}`,
        sourceType: 'company_jd',
        companyName: c.name,
        title: `${c.name} Official Drive & Job Description`,
        content: combined.trim(),
        tags: [c.name, c.industry || 'Tech', ...(c.roles || [])],
        metadata: { round: 'Drive JD', topic: c.industry || 'Software', difficulty: 'Standard', role: (c.roles || [])[0] || 'SWE' },
      });
    }
  }

  if (PrepQuestion) {
    const prepQs = await PrepQuestion.find({}).limit(120).lean();
    for (const q of prepQs) {
      candidates.push({
        docId: `prep-${q._id}`,
        sourceType: 'prep_question',
        companyName: (q.companies && q.companies[0]) || 'General',
        title: q.title,
        content: `Topic: ${q.topic} (${q.subTopic || 'Core'}). Companies: ${(q.companies || []).join(', ')}. Question: ${q.question}. Key Solution: ${q.solution}`,
        tags: [q.topic, q.subTopic, ...(q.companies || [])].filter(Boolean),
        metadata: { round: q.topic, topic: q.subTopic || q.topic, difficulty: q.difficulty || 'Medium', role: 'Candidate' },
      });
    }
  }

  if (Interview) {
    const interviews = await Interview.find({}).populate('company', 'name').limit(80).lean();
    for (const exp of interviews) {
      const compName = exp.company?.name || 'General';
      const roundsSummary = (exp.rounds || []).map(r => `${r.roundName}: ${r.description}`).join('; ');
      candidates.push({
        docId: `interview-${exp._id}`,
        sourceType: 'interview_exp',
        companyName: compName,
        title: `${compName} Senior Interview Experience (${exp.role})`,
        content: `Company: ${compName}. Role: ${exp.role}. Difficulty: ${exp.difficulty}. Rounds: ${roundsSummary}. Questions Asked: ${exp.questionsAsked || ''}. Tips: ${exp.tips || ''}`,
        tags: [compName, exp.role, exp.difficulty].filter(Boolean),
        metadata: { round: 'Senior Experience', topic: exp.role, difficulty: exp.difficulty || 'Medium', role: exp.role },
      });
    }
  }

  let indexedCount = 0;
  let lastModel = 'local-semantic-hash-v1';
  let lastDims = LOCAL_EMBEDDING_DIMS;

  if (VectorKnowledge) {
    for (const item of candidates) {
      const existing = await VectorKnowledge.findOne({ docId: item.docId }).select('content embeddingModel dimensions').lean();
      if (existing && existing.content === item.content) {
        indexedCount++;
        lastModel = existing.embeddingModel || lastModel;
        lastDims = existing.dimensions || lastDims;
        continue;
      }
      const { vector, model, dimensions } = await generateEmbedding(`${item.title}. ${item.content}`, genAI);
      lastModel = model;
      lastDims = dimensions;
      await VectorKnowledge.findOneAndUpdate(
        { docId: item.docId },
        {
          ...item,
          embedding: vector,
          embeddingModel: model,
          dimensions,
        },
        { upsert: true, new: true }
      );
      indexedCount++;
    }
  }

  return { indexedCount, embeddingModel: lastModel, dimensions: lastDims };
}

/**
 * Retrieves top-K semantically relevant chunks from MongoDB VectorKnowledge (or provided docs),
 * combining vector cosine similarity with target company relevance boosting.
 */
async function retrieveRelevantChunks({ queryText, queryVector = null, companyName = '', topK = 6, VectorKnowledge = null, docs = null }) {
  let pool = docs;
  if (!pool && VectorKnowledge) {
    pool = await VectorKnowledge.find({}).lean();
  }
  if (!pool || pool.length === 0) {
    pool = DEFAULT_RAG_KNOWLEDGE.map(d => {
      const { vector, model, dimensions } = {
        vector: computeLocalSemanticEmbedding(`${d.title}. ${d.content}`),
        model: 'local-semantic-hash-v1',
        dimensions: LOCAL_EMBEDDING_DIMS,
      };
      return { ...d, embedding: vector, embeddingModel: model, dimensions };
    });
  }

  const targetLocalVec = computeLocalSemanticEmbedding(queryText || '');
  const companyLower = String(companyName || '').trim().toLowerCase();

  const scored = pool.map(doc => {
    let sim = 0;
    if (queryVector && Array.isArray(doc.embedding) && doc.embedding.length === queryVector.length) {
      sim = cosineSimilarity(queryVector, doc.embedding);
    } else {
      const docLocalVec = (doc.embedding && doc.embedding.length === LOCAL_EMBEDDING_DIMS)
        ? doc.embedding
        : computeLocalSemanticEmbedding(`${doc.title}. ${doc.content}`);
      sim = cosineSimilarity(targetLocalVec, docLocalVec);
    }

    const docCompLower = String(doc.companyName || '').toLowerCase();
    const docTagsLower = (doc.tags || []).map(t => String(t).toLowerCase());
    const companyBoost = (companyLower && (docCompLower.includes(companyLower) || docTagsLower.some(t => t.includes(companyLower)))) ? 0.16 : 0;

    return {
      docId: doc.docId,
      title: doc.title,
      sourceType: doc.sourceType,
      companyName: doc.companyName || 'General',
      content: doc.content,
      tags: doc.tags || [],
      metadata: doc.metadata || {},
      similarityScore: Number(clamp(sim + companyBoost, 0, 0.99).toFixed(3)),
      rawCosine: Number(sim.toFixed(3)),
      snippet: doc.content.length > 170 ? `${doc.content.slice(0, 167)}...` : doc.content,
    };
  });

  scored.sort((a, b) => b.similarityScore - a.similarityScore);
  return scored.slice(0, topK);
}

/**
 * Performs structured technical skill gap analysis comparing JD requirements
 * against resume skills and identifying exact Round 1 preparation concepts.
 */
function detectTechnicalSkillGaps(resumeText = '', jdText = '', companyName = '') {
  const resumeLower = String(resumeText || '').toLowerCase();
  const jdLower = String(jdText || '').toLowerCase();

  const matchedSkills = [];
  const skillGaps = [];

  for (const entry of SKILL_GAP_PLAYBOOK) {
    const inJd = entry.patterns.some(p => jdLower.includes(p));
    const inResume = entry.patterns.some(p => resumeLower.includes(p));

    if (inJd && inResume) {
      matchedSkills.push(entry.skill);
    } else if (inJd && !inResume) {
      const matchedAlt = entry.alternatives.filter(alt => resumeLower.includes(alt));
      const altLabel = matchedAlt.length > 0
        ? matchedAlt.map(a => a.toUpperCase()).slice(0, 2).join(' / ')
        : 'Not explicitly demonstrated in resume';

      skillGaps.push({
        requiredSkill: entry.skill,
        resumeAlternative: matchedAlt.length > 0 ? `Your resume shows ${altLabel}` : altLabel,
        gapSeverity: matchedAlt.length > 0 ? 'High' : 'Critical',
        explanation: `${companyName || 'This role'} requires ${entry.skill}${matchedAlt.length > 0 ? `, whereas your resume currently highlights ${altLabel}` : ''}. ${entry.whyImportant}`,
        topConcepts: entry.topConcepts,
      });
    }
  }

  // Also check explicit single tech keywords from resume/JD for matched skills pill bar
  const techChecklist = [
    'JavaScript', 'TypeScript', 'Python', 'Java', 'C++', 'React', 'Node.js',
    'Express', 'MongoDB', 'MySQL', 'PostgreSQL', 'AWS', 'Docker', 'Kubernetes',
    'Redis', 'DynamoDB', 'Kafka', 'Git', 'REST API', 'System Design', 'DSA',
  ];
  for (const tech of techChecklist) {
    const key = tech.toLowerCase();
    if (resumeLower.includes(key) && jdLower.includes(key) && !matchedSkills.includes(tech)) {
      matchedSkills.push(tech);
    }
  }

  return { matchedSkills, skillGaps };
}

/**
 * Deterministic RAG synthesis fallback used when GEMINI_API_KEY is unconfigured or unavailable.
 * Grounds recommendations strictly in retrieved MongoDB vector chunks and skill gaps.
 */
function synthesizeOfflineRagAnalysis({ companyName, role, semanticScore, matchedSkills, skillGaps, retrievedSources }) {
  const comp = companyName || 'Target Company';
  const targetRole = role || 'Software Engineer';

  const gapsToUse = skillGaps.length > 0 ? skillGaps : [
    {
      requiredSkill: 'Production System Design & Scale',
      resumeAlternative: 'Your resume emphasizes project-level implementation',
      gapSeverity: 'Medium',
      explanation: `${comp} evaluates horizontal scaling, caching, and failure handling in ${targetRole} interviews.`,
      topConcepts: [
        'Load Balancing, Consistent Hashing & Database Read Replicas',
        'Caching Patterns (Cache-Aside vs Write-Through) & Eviction Policies',
        'Rate Limiting (Token Bucket) & Asynchronous Queue Decoupling',
      ],
    },
  ];

  const matchLevel =
    semanticScore >= 78 ? 'Strong Fit' :
    semanticScore >= 60 ? 'Good Alignment' :
    semanticScore >= 42 ? 'Moderate Gap' : 'Critical Gap';

  const topGapNames = gapsToUse.slice(0, 3).map(g => g.requiredSkill).join(', ');
  const summary = `Semantic vector analysis scored your resume at ${semanticScore}% alignment for ${comp} (${targetRole}). ` +
    (matchedSkills.length > 0 ? `Strong overlap detected in ${matchedSkills.slice(0, 4).join(', ')}. ` : '') +
    `To clear Round 1 shortlisting & technical screening, prioritize bridging: ${topGapNames}.`;

  const targetedActionPlan = gapsToUse.slice(0, 3).map((gap, i) => ({
    step: i + 1,
    priority: i === 0 ? 'P0 - Urgent' : i === 1 ? 'P1 - High' : 'P2 - Core',
    title: `Bridge ${gap.requiredSkill} Gap`,
    action: `${gap.resumeAlternative}. Master ${gap.topConcepts[0]} and add a measurable architecture bullet to your top project demonstrating ${gap.requiredSkill}.`,
    estimatedTime: i === 0 ? '2–3 Days' : '3–4 Days',
  }));

  targetedActionPlan.push({
    step: targetedActionPlan.length + 1,
    priority: 'P1 - Practice',
    title: `Review ${comp} Retrieved Interview Patterns`,
    action: retrievedSources[0]
      ? `Study retrieved context "${retrievedSources[0].title}" and rehearse structured trade-off explanations.`
      : `Practice timed 45-minute coding + system design rounds tailored to ${comp}.`,
    estimatedTime: '2 Days',
  });

  // Ground 5 practice questions in retrieved RAG chunks + detected gaps
  const practiceQuestions = [];
  const primaryGap = gapsToUse[0];
  const secondaryGap = gapsToUse[1] || gapsToUse[0];

  practiceQuestions.push({
    type: 'System Design',
    title: `Design ${comp}-Scale ${primaryGap.requiredSkill} Architecture`,
    difficulty: 'Hard',
    question: `How would you migrate a high-traffic ${comp} service from ${primaryGap.resumeAlternative.replace('Your resume shows ', '')} to ${primaryGap.requiredSkill} handling 50,000 req/sec with <15ms p99 latency?`,
    whyAsked: `Directly targets your primary JD gap (${primaryGap.requiredSkill}) detected via vector analysis.`,
    keyApproach: `Discuss data partitioning/key cardinality, replication lag vs consistency tradeoffs, caching layer integration, and failure recovery.`,
    hints: primaryGap.topConcepts.slice(0, 2),
    retrievedFrom: retrievedSources[0]?.title || `${comp} RAG Knowledge Vector`,
  });

  practiceQuestions.push({
    type: 'Coding',
    title: `Implement Thread-Safe LRU Cache with TTL`,
    difficulty: 'Medium',
    question: `Design and code an O(1) Least Recently Used (LRU) Cache supporting get(key), put(key, value, ttlMs), and automatic expired-entry eviction.`,
    whyAsked: `Top Round 1 coding problem at ${comp} testing HashMap + Doubly Linked List + caching fundamentals.`,
    keyApproach: `Combine an unordered HashMap for O(1) node lookup with a Doubly Linked List for O(1) recency promotion and tail eviction.`,
    hints: ['Maintain head/tail sentinel nodes to eliminate null boundary checks.', 'Check expiration timestamp lazily on get() and proactively during eviction.'],
    retrievedFrom: retrievedSources[1]?.title || `${comp} Coding Matrix`,
  });

  practiceQuestions.push({
    type: 'System Design',
    title: `Design Idempotent High-Concurrency Registration / Order Limiter`,
    difficulty: 'Hard',
    question: `Design a ${comp} flash-event system where 5,000 users click "Submit" in the exact same second for 200 slots, ensuring zero overbooking and duplicate-click safety.`,
    whyAsked: `Tests distributed locking, atomic conditional database updates, and token bucket rate limiting.`,
    keyApproach: `Combine Idempotency-Key deduplication, Redis/Token-Bucket rate limiting at edge, and atomic conditional DB increments ($lt capacity).`,
    hints: ['Avoid read-then-write TOCTOU race conditions.', 'Return deterministic 200/409 responses on client retry using stored idempotency records.'],
    retrievedFrom: retrievedSources[2]?.title || 'Distributed Concurrency Vector',
  });

  practiceQuestions.push({
    type: 'Coding',
    title: `Shortest Dependency Resolution / Service Startup Order`,
    difficulty: 'Medium',
    question: `Given N microservices at ${comp} and a list of dependency pairs [serviceA, serviceB], compute a valid startup sequence or detect circular dependency deadlocks.`,
    whyAsked: `Graphs & Topological Sort frequently appear in ${comp} Round 1 online & technical interviews.`,
    keyApproach: `Build an adjacency list with in-degree counts and execute Kahn's BFS Topological Sort. If visited count < N, a cycle exists.`,
    hints: ['Track inDegree array for O(V + E) time complexity.', 'Use a queue initialized with all zero in-degree services.'],
    retrievedFrom: retrievedSources[3]?.title || 'Algorithm Knowledge Chunk',
  });

  practiceQuestions.push({
    type: 'System Design',
    title: `Architect Resilient Async Pipeline Using ${secondaryGap.requiredSkill}`,
    difficulty: 'Medium',
    question: `Walk through how ${comp} can incorporate ${secondaryGap.requiredSkill} to eliminate cascading failures during traffic spikes.`,
    whyAsked: `Probes real-world tradeoff awareness on ${secondaryGap.requiredSkill} highlighted in the ${comp} JD.`,
    keyApproach: `Explain decoupling producers/consumers, bounded queues, circuit breakers, exponential backoff retries, and observability metrics.`,
    hints: secondaryGap.topConcepts.slice(0, 2),
    retrievedFrom: retrievedSources[0]?.title || `${comp} Architecture Guide`,
  });

  return {
    matchLevel,
    summary,
    skillGaps: gapsToUse,
    targetedActionPlan,
    practiceQuestions,
  };
}

/**
 * Executes the full RAG-Powered Placement Copilot pipeline:
 * 1. Syncs & queries MongoDB VectorKnowledge
 * 2. Chunks resume and generates dense embeddings
 * 3. Computes semantic vector similarity score (overall + chunk-level)
 * 4. Retrieves Top-K relevant context chunks from MongoDB
 * 5. Augments Gemini LLM prompt (with deterministic fallback) to return Action Plan + 5 Questions
 */
async function runRagCopilotAnalysis({
  resumeText,
  jobDescription,
  companyName = 'Target Company',
  role = 'Software Engineer',
  models = {},
  genAI = null,
}) {
  const { Company, PrepQuestion, Interview, VectorKnowledge } = models;

  // 1. Sync vector store in MongoDB if models supplied
  let kbStats = { indexedCount: DEFAULT_RAG_KNOWLEDGE.length, embeddingModel: 'local-semantic-hash-v1', dimensions: LOCAL_EMBEDDING_DIMS };
  if (VectorKnowledge) {
    kbStats = await syncKnowledgeBaseToMongo({ Company, PrepQuestion, Interview, VectorKnowledge, genAI });
  }

  // 2. Chunk resume & embed resume + JD
  const resumeChunks = chunkText(resumeText, 420, 60);
  const fullQueryText = `${companyName} ${role}. ${jobDescription}`;

  const [resumeEmb, jdEmb] = await Promise.all([
    generateEmbedding(resumeText, genAI),
    generateEmbedding(fullQueryText, genAI),
  ]);

  // Also compute local semantic vectors for consistent cross-comparison & chunk breakdown
  const jdLocalVec = computeLocalSemanticEmbedding(fullQueryText);
  const resumeLocalVec = computeLocalSemanticEmbedding(resumeText);

  let rawSimilarity = 0;
  if (resumeEmb.model === jdEmb.model && resumeEmb.vector.length === jdEmb.vector.length) {
    rawSimilarity = cosineSimilarity(resumeEmb.vector, jdEmb.vector);
  } else {
    rawSimilarity = cosineSimilarity(resumeLocalVec, jdLocalVec);
  }

  // Chunk-level vector similarity matrix
  const chunkMatches = resumeChunks.slice(0, 6).map(chunk => {
    const chunkVec = computeLocalSemanticEmbedding(chunk.text);
    const sim = cosineSimilarity(chunkVec, jdLocalVec);
    return {
      section: chunk.section,
      similarity: Math.round(clamp(sim * 100 * 1.15, 12, 98)),
      snippet: chunk.text.length > 130 ? `${chunk.text.slice(0, 127)}...` : chunk.text,
    };
  });

  // 3. Retrieve Top-K context chunks from MongoDB Vector Store
  const retrievedSources = await retrieveRelevantChunks({
    queryText: `${fullQueryText}\nResume Highlights: ${resumeText.slice(0, 600)}`,
    queryVector: jdEmb.vector,
    companyName,
    topK: 6,
    VectorKnowledge,
  });

  // 4. Skill gap detection & semantic score calibration
  const { matchedSkills, skillGaps } = detectTechnicalSkillGaps(resumeText, jobDescription, companyName);

  // Calibrate semantic score combining raw cosine similarity + skill coverage signal
  const totalEvaluatedSkills = matchedSkills.length + skillGaps.length;
  const skillCoverageRatio = totalEvaluatedSkills > 0 ? matchedSkills.length / totalEvaluatedSkills : 0.55;
  const semanticScore = Math.round(clamp((rawSimilarity * 62) + (skillCoverageRatio * 38), 18, 97));

  const embeddingEngineLabel = jdEmb.model === 'gemini-text-embedding-004'
    ? `Google Gemini text-embedding-004 (${jdEmb.dimensions}d)`
    : `Semantic Concept Vectorizer (${jdEmb.dimensions}d)`;

  // 5. Augmented LLM Generation (Gemini) with grounded fallback
  let generated = null;
  if (genAI && process.env.GEMINI_API_KEY) {
    const ragContextBlock = retrievedSources
      .map((s, i) => `[Source ${i + 1} | ${s.sourceType} | Sim=${s.similarityScore}] ${s.title}: ${s.content}`)
      .join('\n\n');

    const prompt = `
You are an elite Staff Engineer & RAG Placement Copilot helping a student crack ${companyName} for the "${role}" role.

COMPUTED VECTOR SIMILARITY: ${semanticScore}% (Raw Cosine: ${rawSimilarity.toFixed(3)})
MATCHED SKILLS: ${matchedSkills.join(', ') || 'None detected explicitly'}
DETECTED GAPS BASELINE: ${JSON.stringify(skillGaps.map(g => ({ required: g.requiredSkill, resumeHas: g.resumeAlternative })))}

RETRIEVED KNOWLEDGE FROM MONGODB VECTOR STORE (Top-K RAG Context):
${ragContextBlock}

STUDENT RESUME:
${resumeText.slice(0, 4500)}

TARGET JOB DESCRIPTION:
${jobDescription.slice(0, 3000)}

INSTRUCTIONS:
1. Perform concrete side-by-side gap comparisons (example format: "${companyName} requires DynamoDB & Distributed Caching. Your resume shows MySQL. Here are the top 3 DynamoDB concepts they ask in Round 1.").
2. Provide 3-4 actionable Targeted Action Plan steps.
3. Generate EXACTLY 5 ${companyName}-specific practice questions mixing "Coding" and "System Design", grounded in the retrieved vector context and missing skills.

Respond ONLY with valid JSON matching this exact schema (no markdown fences):
{
  "matchLevel": "Strong Fit|Good Alignment|Moderate Gap|Critical Gap",
  "summary": "2-3 sentence RAG executive assessment",
  "skillGaps": [
    {
      "requiredSkill": "Skill required by JD",
      "resumeAlternative": "What the resume shows instead (e.g. Your resume shows MySQL)",
      "gapSeverity": "Critical|High|Medium",
      "explanation": "1-2 sentences explaining why this matters for ${companyName}",
      "topConcepts": ["Concept 1 asked in Round 1", "Concept 2", "Concept 3"]
    }
  ],
  "targetedActionPlan": [
    {
      "step": 1,
      "priority": "P0 - Urgent",
      "title": "Short action title",
      "action": "Specific guidance referencing their resume & JD",
      "estimatedTime": "2-3 Days"
    }
  ],
  "practiceQuestions": [
    {
      "type": "Coding|System Design",
      "title": "Short question title",
      "difficulty": "Easy|Medium|Hard",
      "question": "Detailed company-specific problem statement",
      "whyAsked": "Why ${companyName} asks this based on JD/RAG context",
      "keyApproach": "Optimal technical approach / time complexity",
      "hints": ["Hint 1", "Hint 2"],
      "retrievedFrom": "Title of retrieved vector source used"
    }
  ]
}`;

    const candidateModels = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
    for (const modelName of candidateModels) {
      try {
        const llm = genAI.getGenerativeModel({ model: modelName });
        const llmRes = await llm.generateContent(prompt);
        const rawText = llmRes.response.text();
        const cleaned = rawText.replace(/```json|```/g, '').trim();
        const parsed = JSON.parse(cleaned);
        if (parsed && Array.isArray(parsed.practiceQuestions) && parsed.practiceQuestions.length >= 3) {
          generated = parsed;
          break;
        }
      } catch {
        // Try next Gemini model or fall back to deterministic RAG synthesizer
      }
    }
  }

  if (!generated) {
    generated = synthesizeOfflineRagAnalysis({
      companyName,
      role,
      semanticScore,
      matchedSkills,
      skillGaps,
      retrievedSources,
    });
  }

  return {
    companyName,
    role,
    semanticScore,
    vectorSimilarityRaw: Number(rawSimilarity.toFixed(4)),
    embeddingEngine: embeddingEngineLabel,
    matchLevel: generated.matchLevel,
    summary: generated.summary,
    matchedSkills,
    skillGaps: generated.skillGaps,
    targetedActionPlan: generated.targetedActionPlan,
    practiceQuestions: generated.practiceQuestions.slice(0, 5),
    retrievedSources,
    chunkMatches,
    knowledgeBaseStats: kbStats,
  };
}

module.exports = {
  LOCAL_EMBEDDING_DIMS,
  DEFAULT_RAG_KNOWLEDGE,
  chunkText,
  computeLocalSemanticEmbedding,
  generateEmbedding,
  cosineSimilarity,
  buildAtlasVectorSearchPipeline,
  syncKnowledgeBaseToMongo,
  retrieveRelevantChunks,
  detectTechnicalSkillGaps,
  synthesizeOfflineRagAnalysis,
  runRagCopilotAnalysis,
};
