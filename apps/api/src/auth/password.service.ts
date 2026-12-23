import { Injectable } from '@nestjs/common';

import * as argon2 from 'argon2';

/**
 * 密码哈希服务。
 *
 * 只负责：
 * 1. 生成密码 Hash。
 * 2. 验证密码与 Hash 是否匹配。
 *
 * 不负责用户查询和注册业务。
 */
@Injectable()
export class PasswordService {
  private readonly options: argon2.HashOptions = {
    type: argon2.argon2id,
    // 19 MiB
    memoryCost: 19_456,
    // 两次迭代
    timeCost: 2,
    // 一个并行 lane
    parallelism: 1,
  };

  async hash(password: string): Promise<string> {
    return argon2.hash(password, this.options);
  }

  async verify(
    passwordHash: string,
    password: string,
  ): Promise<boolean> {
    return argon2.verify(passwordHash, password);
  }
}