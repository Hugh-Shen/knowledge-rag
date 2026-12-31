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
  isIndexingJobIdempotencyConflict,
  DocumentIngestionRepository,
  VectorRepository,
  ContextRepository,
  InvitationRepository,
  KnowledgeBaseRepository,
  TenantMemberRepository,
} from './repositories/index.js';

export type {
  DocumentListItem,
  DocumentStatusValue,
  DocumentProcessingStatus,
  DocumentPublicationStatus,
  IndexingJobTypeValue,
  IndexingJobStatusValue,
  ContextChunkAnchor,
  AdjacentChunkRecord,
  CreateInvitationRecord,
  CreateInvitedRegistrationRecord,
  CreateKnowledgeBaseRecord,
  AddKnowledgeBaseMemberRecord,
  KnowledgeBaseMemberRecord,
  TenantMemberRecord,
} from './repositories/index.js';

export type {
  VectorSearchCandidate,
  VectorSearchInput,
} from './repositories/vector.repository.js';

export type {
  MessageRole,
  MessageStatus,
  GenerationRunStatus,
} from './generated/prisma/enums.js';