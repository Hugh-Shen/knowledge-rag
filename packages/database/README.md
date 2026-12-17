# @knowledge-rag/database

数据库基础设施包。

负责：

- Prisma Schema
- Database Migration
- Prisma Client
- Database Repository
- PostgreSQL 数据访问
- pgvector VectorRepository

业务领域类型和纯业务逻辑放在 @knowledge-rag/rag-core。

具体数据库实现由本包负责。

当前阶段只初始化 Package 边界。
Prisma 集成在小结 2 开始，核心业务实体在小结 3 设计。