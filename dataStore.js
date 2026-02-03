import fs from 'fs';
import path from 'path';

const dataPath = process.env.DATABASE_PATH || './data/app.json';
const resolvedPath = path.resolve(dataPath);
const dir = path.dirname(resolvedPath);

if (!fs.existsSync(dir)) {
  fs.mkdirSync(dir, { recursive: true });
}

const defaultData = {
  users: [],
  quarters: [],
  goals: [],
  subtasks: [],
  financialTargets: [],
  counters: {
    users: 0,
    quarters: 0,
    goals: 0,
    subtasks: 0,
    financialTargets: 0,
  },
};

const readData = () => {
  if (!fs.existsSync(resolvedPath)) {
    return structuredClone(defaultData);
  }
  const raw = fs.readFileSync(resolvedPath, 'utf-8');
  try {
    return JSON.parse(raw);
  } catch {
    return structuredClone(defaultData);
  }
};

const writeData = (data) => {
  fs.writeFileSync(resolvedPath, JSON.stringify(data, null, 2));
};

const data = readData();

const seedData = () => {
  if (data.users.length === 0) {
    data.users.push(
      { id: ++data.counters.users, name: 'Avery HR', role: 'hr', unit: 'People Ops', manager: 'Executive Team' },
      { id: ++data.counters.users, name: 'Morgan Patel', role: 'manager', unit: 'Customer Success' },
      { id: ++data.counters.users, name: 'Riley Chen', role: 'manager', unit: 'Sales - West' },
      {
        id: ++data.counters.users,
        name: 'Jordan Lee',
        role: 'employee',
        unit: 'Customer Success',
        manager: 'Morgan Patel',
      },
      {
        id: ++data.counters.users,
        name: 'Taylor Kim',
        role: 'employee',
        unit: 'Sales - West',
        manager: 'Riley Chen',
      }
    );
  }

  if (data.quarters.length === 0) {
    data.quarters.push({
      id: ++data.counters.quarters,
      name: 'Q1 2026',
      start_date: '2026-01-01',
      end_date: '2026-03-31',
      locked: 0,
    });
  }

  writeData(data);
};

seedData();

const persist = () => writeData(data);

export default {
  data,
  persist,
};
