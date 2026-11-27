// 数据库工具
import {Pool} from 'pg';
import 'dotenv/config';
// mcp server 独立进程，需要初始化数据库连接
const pool = new Pool({connectionString: process.env.DATABASE_URL});

export async function handleDatabaseQuery(args: {name?: string, limit?: number}): Promise<string> {
    const {name, limit = 10} = args;
    // 构造查询条件（使用参数化查询，避免 SQL 注入）
    const conditions: string[] = [];
    const params: unknown[] = [];
    if (name) {
        params.push(`%${name}%`);
        conditions.push(`name ILIKE $${params.length}`);
    }
    params.push(limit);
    const query = `
    SELECT id, email, name, age
    FROM users
    ${conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''}
    LIMIT $${params.length}
    `;
    const result = await pool.query(query, params);
    const users = result.rows;
    const userList = users.map((user) => `ID: ${user.id}, Name: ${user.name}, Email: ${user.email}, Age: ${user.age}`).join('\n');
    return `Found ${users.length} users:\n${userList}`;
}
