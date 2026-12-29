export {
  createDatabaseClient,
} from './client.js';

export type {
  DatabaseClientOptions,
} from './client.js';

export {
  DatabaseModule,
} from './database.module.js';

export type {
  DatabaseModuleAsyncOptions,
} from './database.module.js';

export {
  PrismaService,
} from './prisma.service.js';

export {
  AuthUserRecord,
  AuthRepository,
  UserProfileRecord,
  UserRepository,
  CreateUserRecord,
  CreateRegistrationRecord,
  CreateSessionRecord,
  AuthorizationRepository,
  ConversationRepository,
  DocumentRepository,
  DocumentIngestionRepository,
  VectorRepository,
} from './repositories/index.js';

export type {
  DocumentListItem,
  DocumentStatusValue,
  DocumentProcessingStatus,
  DocumentPublicationStatus,
  IndexingJobTypeValue,
  IndexingJobStatusValue,
} from './repositories/index.js';

export type {
  VectorSearchCandidate,
  VectorSearchInput,
} from './repositories/vector.repository.js';