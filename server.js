import http from 'http';
import fs from 'fs';
import path from 'path';
import url from 'url';
import store from './dataStore.js';

const port = Number(process.env.PORT || 3000);
const publicDir = path.join(process.cwd(), 'public');

const sendJson = (res, statusCode, payload) => {
  res.writeHead(statusCode, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(payload));
};

const parseBody = (req) => new Promise((resolve, reject) => {
  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
  });
  req.on('end', () => {
    if (!body) {
      resolve({});
      return;
    }
    try {
      resolve(JSON.parse(body));
    } catch (error) {
      reject(error);
    }
  });
});

const getUserFromRequest = (req) => {
  const userId = Number(req.headers['x-user-id']);
  if (!userId) return null;
  return store.data.users.find((user) => user.id === userId) || null;
};

const requireRole = (user, roles) => user && roles.includes(user.role);

const isQuarterLocked = (quarterId) => {
  const quarter = store.data.quarters.find((item) => item.id === Number(quarterId));
  return quarter ? Boolean(quarter.locked) : false;
};

const handleApi = async (req, res, parsedUrl) => {
  const { pathname, query } = parsedUrl;

  if (req.method === 'GET' && pathname === '/api/users') {
    return sendJson(res, 200, store.data.users);
  }

  if (req.method === 'GET' && pathname === '/api/quarters') {
    const quarters = [...store.data.quarters].sort((a, b) => b.start_date.localeCompare(a.start_date));
    return sendJson(res, 200, quarters);
  }

  if (req.method === 'POST' && pathname === '/api/quarters') {
    const user = getUserFromRequest(req);
    if (!requireRole(user, ['hr'])) {
      return sendJson(res, 403, { error: 'HR access required.' });
    }
    const body = await parseBody(req);
    const { name, startDate, endDate } = body;
    if (!name || !startDate || !endDate) {
      return sendJson(res, 400, { error: 'Missing quarter details.' });
    }
    const quarter = {
      id: ++store.data.counters.quarters,
      name,
      start_date: startDate,
      end_date: endDate,
      locked: 0,
    };
    store.data.quarters.push(quarter);
    store.persist();
    return sendJson(res, 201, { id: quarter.id });
  }

  if (req.method === 'POST' && pathname?.startsWith('/api/quarters/') && pathname.endsWith('/lock')) {
    const user = getUserFromRequest(req);
    if (!requireRole(user, ['hr'])) {
      return sendJson(res, 403, { error: 'HR access required.' });
    }
    const parts = pathname.split('/');
    const quarterId = Number(parts[3]);
    const quarter = store.data.quarters.find((item) => item.id === quarterId);
    if (!quarter) {
      return sendJson(res, 404, { error: 'Quarter not found.' });
    }
    quarter.locked = 1;
    store.persist();
    return sendJson(res, 200, { status: 'locked' });
  }

  if (req.method === 'GET' && pathname === '/api/goals') {
    const userId = Number(query.userId);
    const quarterId = Number(query.quarterId);
    if (!userId || !quarterId) {
      return sendJson(res, 400, { error: 'userId and quarterId are required.' });
    }

    const goals = store.data.goals
      .filter((goal) => goal.user_id === userId && goal.quarter_id === quarterId)
      .sort((a, b) => b.id - a.id)
      .map((goal) => ({
        ...goal,
        user_name: store.data.users.find((user) => user.id === goal.user_id)?.name || 'Unknown',
        subtasks: store.data.subtasks.filter((task) => task.goal_id === goal.id),
      }));

    return sendJson(res, 200, goals);
  }

  if (req.method === 'POST' && pathname === '/api/goals') {
    const user = getUserFromRequest(req);
    if (!requireRole(user, ['hr', 'employee'])) {
      return sendJson(res, 403, { error: 'User access required.' });
    }
    const body = await parseBody(req);
    const { userId, quarterId, title, weight } = body;
    if (!userId || !quarterId || !title || weight === undefined) {
      return sendJson(res, 400, { error: 'Missing goal fields.' });
    }
    if (user.role === 'employee' && Number(userId) !== user.id) {
      return sendJson(res, 403, { error: 'Employees can only create their own goals.' });
    }
    if (isQuarterLocked(quarterId)) {
      return sendJson(res, 400, { error: 'Quarter is locked. Goals cannot be added.' });
    }
    const goal = {
      id: ++store.data.counters.goals,
      user_id: Number(userId),
      quarter_id: Number(quarterId),
      title,
      weight: Number(weight),
      created_at: new Date().toISOString(),
    };
    store.data.goals.push(goal);
    store.persist();
    return sendJson(res, 201, { id: goal.id });
  }

  if (req.method === 'POST' && pathname === '/api/subtasks') {
    const user = getUserFromRequest(req);
    if (!requireRole(user, ['hr', 'employee'])) {
      return sendJson(res, 403, { error: 'User access required.' });
    }
    const body = await parseBody(req);
    const { goalId, title, weight } = body;
    if (!goalId || !title || weight === undefined) {
      return sendJson(res, 400, { error: 'Missing subtask fields.' });
    }
    const goal = store.data.goals.find((item) => item.id === Number(goalId));
    if (!goal) {
      return sendJson(res, 404, { error: 'Goal not found.' });
    }
    if (user.role === 'employee' && goal.user_id !== user.id) {
      return sendJson(res, 403, { error: 'Employees can only add subtasks to their own goals.' });
    }
    if (isQuarterLocked(goal.quarter_id)) {
      return sendJson(res, 400, { error: 'Quarter is locked. Subtasks cannot be added.' });
    }
    const subtask = {
      id: ++store.data.counters.subtasks,
      goal_id: Number(goalId),
      title,
      weight: Number(weight),
      progress: 0,
    };
    store.data.subtasks.push(subtask);
    store.persist();
    return sendJson(res, 201, { id: subtask.id });
  }

  if (req.method === 'PATCH' && pathname?.startsWith('/api/subtasks/') && pathname.endsWith('/progress')) {
    const user = getUserFromRequest(req);
    if (!requireRole(user, ['employee', 'hr'])) {
      return sendJson(res, 403, { error: 'User access required.' });
    }
    const parts = pathname.split('/');
    const subtaskId = Number(parts[3]);
    const body = await parseBody(req);
    const { progress } = body;
    if (progress === undefined || progress < 0 || progress > 100) {
      return sendJson(res, 400, { error: 'Progress must be between 0 and 100.' });
    }
    const subtask = store.data.subtasks.find((item) => item.id === subtaskId);
    if (!subtask) {
      return sendJson(res, 404, { error: 'Subtask not found.' });
    }
    subtask.progress = Number(progress);
    store.persist();
    return sendJson(res, 200, { status: 'updated' });
  }

  if (req.method === 'GET' && pathname === '/api/financial-targets') {
    const quarterId = Number(query.quarterId);
    if (!quarterId) {
      return sendJson(res, 400, { error: 'quarterId is required.' });
    }
    const targets = store.data.financialTargets
      .filter((target) => target.quarter_id === quarterId)
      .sort((a, b) => b.id - a.id);
    return sendJson(res, 200, targets);
  }

  if (req.method === 'POST' && pathname === '/api/financial-targets') {
    const user = getUserFromRequest(req);
    if (!requireRole(user, ['hr'])) {
      return sendJson(res, 403, { error: 'HR access required.' });
    }
    const body = await parseBody(req);
    const { unitName, quarterId, targetAmount } = body;
    if (!unitName || !quarterId || targetAmount === undefined) {
      return sendJson(res, 400, { error: 'Missing financial target fields.' });
    }
    if (isQuarterLocked(quarterId)) {
      return sendJson(res, 400, { error: 'Quarter is locked. Targets cannot be added.' });
    }
    const target = {
      id: ++store.data.counters.financialTargets,
      unit_name: unitName,
      quarter_id: Number(quarterId),
      target_amount: Number(targetAmount),
      actual_amount: 0,
      created_at: new Date().toISOString(),
    };
    store.data.financialTargets.push(target);
    store.persist();
    return sendJson(res, 201, { id: target.id });
  }

  if (req.method === 'PATCH' && pathname?.startsWith('/api/financial-targets/') && pathname.endsWith('/actual')) {
    const user = getUserFromRequest(req);
    if (!requireRole(user, ['employee', 'hr'])) {
      return sendJson(res, 403, { error: 'User access required.' });
    }
    const parts = pathname.split('/');
    const targetId = Number(parts[3]);
    const body = await parseBody(req);
    const { actualAmount } = body;
    if (actualAmount === undefined) {
      return sendJson(res, 400, { error: 'Missing actual amount.' });
    }
    const target = store.data.financialTargets.find((item) => item.id === targetId);
    if (!target) {
      return sendJson(res, 404, { error: 'Target not found.' });
    }
    target.actual_amount = Number(actualAmount);
    store.persist();
    return sendJson(res, 200, { status: 'updated' });
  }

  if (req.method === 'GET' && pathname === '/api/overview') {
    const quarterId = Number(query.quarterId);
    if (!quarterId) {
      return sendJson(res, 400, { error: 'quarterId is required.' });
    }
    const data = store.data.users.flatMap((user) => {
      const userGoals = store.data.goals.filter(
        (goal) => goal.user_id === user.id && goal.quarter_id === quarterId
      );
      if (userGoals.length === 0) {
        return [
          {
            user_id: user.id,
            user_name: user.name,
            goal_id: null,
            title: null,
            weight: null,
            subtask_id: null,
            subtask_title: null,
            subtask_weight: null,
            progress: null,
          },
        ];
      }
      return userGoals.flatMap((goal) => {
        const subtasks = store.data.subtasks.filter((task) => task.goal_id === goal.id);
        if (subtasks.length === 0) {
          return [
            {
              user_id: user.id,
              user_name: user.name,
              goal_id: goal.id,
              title: goal.title,
              weight: goal.weight,
              subtask_id: null,
              subtask_title: null,
              subtask_weight: null,
              progress: null,
            },
          ];
        }
        return subtasks.map((task) => ({
          user_id: user.id,
          user_name: user.name,
          goal_id: goal.id,
          title: goal.title,
          weight: goal.weight,
          subtask_id: task.id,
          subtask_title: task.title,
          subtask_weight: task.weight,
          progress: task.progress,
        }));
      });
    });

    return sendJson(res, 200, data);
  }

  if (req.method === 'GET' && pathname === '/api/unit-overview') {
    const user = getUserFromRequest(req);
    if (!requireRole(user, ['manager', 'hr'])) {
      return sendJson(res, 403, { error: 'Manager access required.' });
    }
    const unit = user.unit;
    if (!unit) {
      return sendJson(res, 400, { error: 'Manager business unit/department not set.' });
    }
    const unitUsers = store.data.users.filter((item) => item.unit === unit && item.role === 'employee');
    const quarterId = Number(query.quarterId);
    const scopedQuarterId = quarterId || store.data.quarters[0]?.id;
    const payload = unitUsers.map((employee) => {
      const goals = store.data.goals
        .filter((goal) => goal.user_id === employee.id && goal.quarter_id === scopedQuarterId)
        .map((goal) => ({
          ...goal,
          subtasks: store.data.subtasks.filter((task) => task.goal_id === goal.id),
        }));
      return {
        employee,
        goals,
      };
    });
    return sendJson(res, 200, { unit, quarterId: scopedQuarterId, entries: payload });
  }

  return sendJson(res, 404, { error: 'Not found.' });
};

const serveStatic = (req, res, parsedUrl) => {
  const safePath = parsedUrl.pathname === '/' ? '/index.html' : parsedUrl.pathname;
  const filePath = path.join(publicDir, path.normalize(safePath));
  if (!filePath.startsWith(publicDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const typeMap = {
      '.html': 'text/html',
      '.css': 'text/css',
      '.js': 'text/javascript',
    };
    res.writeHead(200, { 'Content-Type': typeMap[ext] || 'text/plain' });
    res.end(content);
  });
};

const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);
  if (parsedUrl.pathname.startsWith('/api/')) {
    try {
      await handleApi(req, res, parsedUrl);
    } catch (error) {
      sendJson(res, 400, { error: 'Invalid request body.' });
    }
    return;
  }

  serveStatic(req, res, parsedUrl);
});

server.listen(port, () => {
  console.log(`KPI tracker running on http://localhost:${port}`);
});
