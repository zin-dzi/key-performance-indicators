const userSelect = document.getElementById('userSelect');
const quarterSelect = document.getElementById('quarterSelect');
const quarterStatus = document.getElementById('quarterStatus');
const goalOwner = document.getElementById('goalOwner');
const goalSelect = document.getElementById('goalSelect');
const goalsContainer = document.getElementById('goalsContainer');
const financialContainer = document.getElementById('financialContainer');
const hrPanel = document.getElementById('hrPanel');
const roleMessage = document.getElementById('roleMessage');
const employeeSetupPanel = document.getElementById('employeeSetupPanel');
const employeeGoalSelect = document.getElementById('employeeGoalSelect');
const employeeProfilePanel = document.getElementById('employeeProfilePanel');
const employeeName = document.getElementById('employeeName');
const employeeRole = document.getElementById('employeeRole');
const employeeUnit = document.getElementById('employeeUnit');
const employeeManager = document.getElementById('employeeManager');
const employeeQuarter = document.getElementById('employeeQuarter');
const managerPanel = document.getElementById('managerPanel');
const managerOverview = document.getElementById('managerOverview');

const state = {
  users: [],
  quarters: [],
  goals: [],
  financialTargets: [],
};

const apiFetch = async (path, options = {}) => {
  const userId = Number(userSelect.value);
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (userId) {
    headers['X-User-Id'] = userId;
  }
  const response = await fetch(path, { ...options, headers });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Request failed' }));
    throw new Error(error.error || 'Request failed');
  }
  return response.json();
};

const renderQuarterStatus = () => {
  const quarter = state.quarters.find((item) => item.id === Number(quarterSelect.value));
  if (!quarter) {
    quarterStatus.textContent = 'No quarter selected.';
    return;
  }
  quarterStatus.textContent = quarter.locked
    ? `Locked (no changes allowed). ${quarter.name}`
    : `Open for edits. ${quarter.name}`;
};

const buildUserOptions = () => {
  const options = state.users
    .map((user) => `<option value="${user.id}">${user.name} (${user.role})</option>`)
    .join('');
  userSelect.innerHTML = options;
  goalOwner.innerHTML = options;
};

const renderRoleMessage = () => {
  const user = state.users.find((item) => item.id === Number(userSelect.value));
  if (!user) {
    roleMessage.textContent = 'Select a user to see role guidance.';
    return;
  }
  if (user.role === 'hr') {
    roleMessage.textContent = 'HR view: You can create quarters, goals, subtasks, and financial targets.';
    hrPanel.style.display = '';
    employeeSetupPanel.style.display = 'none';
    employeeProfilePanel.style.display = 'none';
    managerPanel.style.display = 'none';
  } else {
    hrPanel.style.display = 'none';
    if (user.role === 'manager') {
      roleMessage.textContent = 'Manager view: Track progress for your business unit/department.';
      employeeSetupPanel.style.display = 'none';
      employeeProfilePanel.style.display = 'none';
      managerPanel.style.display = '';
    } else {
      roleMessage.textContent = 'Employee view: Create your own goals and update progress/actuals.';
      employeeSetupPanel.style.display = '';
      employeeProfilePanel.style.display = '';
      managerPanel.style.display = 'none';
    }
  }
};

const renderEmployeeSnapshot = () => {
  const user = state.users.find((item) => item.id === Number(userSelect.value));
  const quarter = state.quarters.find((item) => item.id === Number(quarterSelect.value));
  if (!user || user.role !== 'employee') {
    return;
  }
  employeeName.textContent = user.name;
  employeeRole.textContent = `Role: ${user.role}`;
  employeeUnit.textContent = `Business unit/department: ${user.unit || 'Not set'}`;
  employeeManager.textContent = `Line manager: ${user.manager || 'Not set'}`;
  employeeQuarter.textContent = `Quarter: ${quarter ? quarter.name : 'Not selected'}`;
};

const renderManagerOverview = async () => {
  const user = state.users.find((item) => item.id === Number(userSelect.value));
  const quarterId = Number(quarterSelect.value);
  if (!user || user.role !== 'manager') {
    managerOverview.innerHTML = '';
    return;
  }
  try {
    const data = await apiFetch(`/api/unit-overview?quarterId=${quarterId}`);
    if (!data.entries.length) {
      managerOverview.innerHTML = '<p class="small">No employees found for this unit yet.</p>';
      return;
    }
    managerOverview.innerHTML = '';
    data.entries.forEach((entry) => {
      const card = document.createElement('div');
      card.className = 'card';
      const goalsMarkup = entry.goals.length
        ? entry.goals
            .map((goal) => {
              const totalWeight = goal.subtasks.reduce((sum, task) => sum + task.weight, 0) || 1;
              const progress = goal.subtasks.reduce(
                (sum, task) => sum + task.progress * (task.weight / totalWeight),
                0
              );
              return `<div class="small"><strong>${goal.title}</strong> · ${Math.round(progress)}% complete</div>`;
            })
            .join('')
        : '<div class="small">No goals yet.</div>';
      card.innerHTML = `
        <h3>${entry.employee.name}</h3>
        <div class="small">Business unit/department: ${entry.employee.unit || 'Not set'}</div>
        ${goalsMarkup}
      `;
      managerOverview.appendChild(card);
    });
  } catch (error) {
    managerOverview.innerHTML = `<p class="small">${error.message}</p>`;
  }
};

const buildQuarterOptions = () => {
  const options = state.quarters
    .map((quarter) => `<option value="${quarter.id}">${quarter.name}</option>`)
    .join('');
  quarterSelect.innerHTML = options;
  renderQuarterStatus();
  renderEmployeeSnapshot();
};

const calculateGoalProgress = (goal) => {
  if (!goal.subtasks.length) return 0;
  const totalWeight = goal.subtasks.reduce((sum, task) => sum + task.weight, 0) || 1;
  const weightedProgress = goal.subtasks.reduce(
    (sum, task) => sum + task.progress * (task.weight / totalWeight),
    0
  );
  return Math.round(weightedProgress);
};

const renderGoals = () => {
  goalsContainer.innerHTML = '';
  if (state.goals.length === 0) {
    goalsContainer.innerHTML = '<p class="small">No goals assigned for this quarter yet.</p>';
    return;
  }

  state.goals.forEach((goal) => {
    const progress = calculateGoalProgress(goal);
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <h3>${goal.title}</h3>
      <div class="small">Owner: ${goal.user_name} · Weight ${goal.weight}%</div>
      <div class="progress-bar"><span style="width: ${progress}%"></span></div>
      <div class="small">${progress}% complete</div>
      <div class="small">Subtasks</div>
      ${goal.subtasks
        .map(
          (task) => `
            <div class="inline">
              <span class="tag">${task.weight}%</span>
              <span>${task.title}</span>
            </div>
            <label for="progress-${task.id}" class="small">Progress</label>
            <input id="progress-${task.id}" type="number" min="0" max="100" value="${task.progress}" data-subtask="${task.id}" class="progress-input" />
          `
        )
        .join('')}
    `;
    goalsContainer.appendChild(card);
  });

  document.querySelectorAll('.progress-input').forEach((input) => {
    input.addEventListener('change', async (event) => {
      const subtaskId = event.target.dataset.subtask;
      const progress = Number(event.target.value);
      try {
        await apiFetch(`/api/subtasks/${subtaskId}/progress`, {
          method: 'PATCH',
          body: JSON.stringify({ progress }),
        });
        await loadGoals();
      } catch (error) {
        alert(error.message);
      }
    });
  });
};

const renderFinancialTargets = () => {
  financialContainer.innerHTML = '';
  if (state.financialTargets.length === 0) {
    financialContainer.innerHTML = '<p class="small">No financial targets created yet.</p>';
    return;
  }

  state.financialTargets.forEach((target) => {
    const percent = target.target_amount
      ? Math.round((target.actual_amount / target.target_amount) * 100)
      : 0;
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <h3>${target.unit_name}</h3>
      <div class="small">Target: ${target.target_amount}</div>
      <div class="progress-bar"><span style="width: ${Math.min(percent, 100)}%"></span></div>
      <div class="small">Actual: ${target.actual_amount} (${percent}% of target)</div>
      <label for="actual-${target.id}" class="small">Update actual</label>
      <input id="actual-${target.id}" type="number" min="0" value="${target.actual_amount}" data-target="${target.id}" class="actual-input" />
    `;
    financialContainer.appendChild(card);
  });

  document.querySelectorAll('.actual-input').forEach((input) => {
    input.addEventListener('change', async (event) => {
      const targetId = event.target.dataset.target;
      const actualAmount = Number(event.target.value);
      try {
        await apiFetch(`/api/financial-targets/${targetId}/actual`, {
          method: 'PATCH',
          body: JSON.stringify({ actualAmount }),
        });
        await loadFinancialTargets();
      } catch (error) {
        alert(error.message);
      }
    });
  });
};

  const loadGoals = async () => {
  const userId = userSelect.value;
  const quarterId = quarterSelect.value;
  if (!userId || !quarterId) return;
  state.goals = await apiFetch(`/api/goals?userId=${userId}&quarterId=${quarterId}`);
  buildGoalOptions();
  renderGoals();
};

  const loadFinancialTargets = async () => {
  const quarterId = quarterSelect.value;
  if (!quarterId) return;
  state.financialTargets = await apiFetch(`/api/financial-targets?quarterId=${quarterId}`);
  renderFinancialTargets();
};

const buildGoalOptions = () => {
  goalSelect.innerHTML = state.goals
    .map((goal) => `<option value="${goal.id}">${goal.title}</option>`)
    .join('');
  employeeGoalSelect.innerHTML = state.goals
    .map((goal) => `<option value="${goal.id}">${goal.title}</option>`)
    .join('');
};

  const loadInitial = async () => {
    state.users = await apiFetch('/api/users');
    state.quarters = await apiFetch('/api/quarters');
    buildUserOptions();
    buildQuarterOptions();
    renderRoleMessage();
    await renderManagerOverview();
    await loadGoals();
    await loadFinancialTargets();
  };

const setupListeners = () => {
  userSelect.addEventListener('change', () => {
    renderRoleMessage();
    renderEmployeeSnapshot();
    renderManagerOverview();
    loadGoals();
  });

  quarterSelect.addEventListener('change', async () => {
    renderQuarterStatus();
    renderEmployeeSnapshot();
    await renderManagerOverview();
    await loadGoals();
    await loadFinancialTargets();
  });

  document.getElementById('createQuarter').addEventListener('click', async () => {
    try {
      await apiFetch('/api/quarters', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('quarterName').value,
          startDate: document.getElementById('quarterStart').value,
          endDate: document.getElementById('quarterEnd').value,
        }),
      });
      state.quarters = await apiFetch('/api/quarters');
      buildQuarterOptions();
    } catch (error) {
      alert(error.message);
    }
  });

  document.getElementById('createGoal').addEventListener('click', async () => {
    try {
      await apiFetch('/api/goals', {
        method: 'POST',
        body: JSON.stringify({
          userId: Number(goalOwner.value),
          quarterId: Number(quarterSelect.value),
          title: document.getElementById('goalTitle').value,
          weight: Number(document.getElementById('goalWeight').value),
        }),
      });
      await loadGoals();
    } catch (error) {
      alert(error.message);
    }
  });

  document.getElementById('createEmployeeGoal').addEventListener('click', async () => {
    try {
      await apiFetch('/api/goals', {
        method: 'POST',
        body: JSON.stringify({
          userId: Number(userSelect.value),
          quarterId: Number(quarterSelect.value),
          title: document.getElementById('employeeGoalTitle').value,
          weight: Number(document.getElementById('employeeGoalWeight').value),
        }),
      });
      await loadGoals();
    } catch (error) {
      alert(error.message);
    }
  });

  document.getElementById('createSubtask').addEventListener('click', async () => {
    try {
      await apiFetch('/api/subtasks', {
        method: 'POST',
        body: JSON.stringify({
          goalId: Number(goalSelect.value),
          title: document.getElementById('subtaskTitle').value,
          weight: Number(document.getElementById('subtaskWeight').value),
        }),
      });
      await loadGoals();
    } catch (error) {
      alert(error.message);
    }
  });

  document.getElementById('createEmployeeSubtask').addEventListener('click', async () => {
    try {
      await apiFetch('/api/subtasks', {
        method: 'POST',
        body: JSON.stringify({
          goalId: Number(employeeGoalSelect.value),
          title: document.getElementById('employeeSubtaskTitle').value,
          weight: Number(document.getElementById('employeeSubtaskWeight').value),
        }),
      });
      await loadGoals();
    } catch (error) {
      alert(error.message);
    }
  });

  document.getElementById('createFinancial').addEventListener('click', async () => {
    try {
      await apiFetch('/api/financial-targets', {
        method: 'POST',
        body: JSON.stringify({
          unitName: document.getElementById('unitName').value,
          quarterId: Number(quarterSelect.value),
          targetAmount: Number(document.getElementById('targetAmount').value),
        }),
      });
      await loadFinancialTargets();
    } catch (error) {
      alert(error.message);
    }
  });

  document.getElementById('lockQuarter').addEventListener('click', async () => {
    try {
      await apiFetch(`/api/quarters/${quarterSelect.value}/lock`, {
        method: 'POST',
      });
      state.quarters = await apiFetch('/api/quarters');
      buildQuarterOptions();
    } catch (error) {
      alert(error.message);
    }
  });
};

loadInitial().catch((error) => {
  console.error(error);
});

setupListeners();
