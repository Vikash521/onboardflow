import { useEffect, useMemo, useState } from 'react'
import { supabase } from './lib/supabase'
import {
  LayoutDashboard,
  Users,
  FolderKanban,
  CheckSquare,
  Settings,
  Plus,
  Search,
  Bell,
  ChevronDown,
  MoreHorizontal,
  CalendarDays,
  Clock3,
  CircleCheck,
  CircleDashed,
  AlertCircle,
  ArrowUpRight,
  X,
  Pencil,
  Trash2,
  Menu,
  Sparkles
} from 'lucide-react'

const today = new Date().toISOString().slice(0, 10)
const pct = p =>
  p.tasks.length
    ? Math.round((p.tasks.filter(t => t.status === 'Completed').length / p.tasks.length) * 100)
    : 0
const fmt = d =>
  d
    ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', {
        day: 'numeric', month: 'short', year: 'numeric'
      })
    : 'No date'

const toUiStatus = status => {
  if (status === 'completed') return 'Completed'
  if (status === 'in_progress' || status === 'in progress') return 'In Progress'
  return 'Pending'
}
const toDbStatus = status => status === 'Completed' ? 'completed' : status === 'In Progress' ? 'in_progress' : 'pending'
const mapCustomer = c => ({
  id: c.id,
  name: c.name,
  email: c.email || '',
  industry: c.industry || c.company || '',
  joined: c.created_at ? c.created_at.slice(0, 10) : today
})
const mapTask = t => ({
  id: t.id,
  title: t.title,
  owner: t.owner || 'Unassigned',
  dueDate: t.due_date || '',
  status: toUiStatus(t.status)
})
const mapProject = (p, tasks) => ({
  id: p.id,
  customerId: p.customer_id,
  name: p.name,
  owner: p.owner || 'Unassigned',
  startDate: p.start_date || '',
  dueDate: p.due_date || '',
  status: p.status === 'completed' ? 'Completed' : 'In Progress',
  tasks: tasks.filter(t => t.project_id === p.id).map(mapTask)
})


function Modal ({ title, onClose, children }) {
  return (
    <div
      className='overlay'
      onMouseDown={e => e.target === e.currentTarget && onClose()}
    >
      <section className='modal'>
        <div className='modal-head'>
          <h2>{title}</h2>
          <button className='icon-btn' onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        {children}
      </section>
    </div>
  )
}
function App () {
  const [customers, setCustomers] = useState([])
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [page, setPage] = useState('Overview')
  const [selected, setSelected] = useState(null)
  const [search, setSearch] = useState('')
  const [modal, setModal] = useState(null)
  const [mobileNav, setMobileNav] = useState(false)

  const loadData = async () => {
    setLoading(true)
    setError('')
    try {
      const [customerResult, projectResult, taskResult] = await Promise.all([
        supabase.from('customers').select('*').order('created_at', { ascending: false }),
        supabase.from('projects').select('*').order('created_at', { ascending: false }),
        supabase.from('tasks').select('*').order('created_at', { ascending: true })
      ])
      const failure = customerResult.error || projectResult.error || taskResult.error
      if (failure) throw failure
      const loadedCustomers = (customerResult.data || []).map(mapCustomer)
      const loadedTasks = taskResult.data || []
      const loadedProjects = (projectResult.data || []).map(p => mapProject(p, loadedTasks))
      setCustomers(loadedCustomers)
      setProjects(loadedProjects)
      if (selected && !loadedProjects.some(p => p.id === selected)) setSelected(null)
    } catch (err) {
      console.error('Supabase load error:', err)
      setError(err.message || 'Unable to load data from Supabase. Check your connection and table permissions.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadData() }, [])

  const active = projects.filter(p => p.status !== 'Completed').length
  const completed = projects.filter(p => p.status === 'Completed').length
  const allTasks = projects.flatMap(p => p.tasks)
  const done = allTasks.filter(t => t.status === 'Completed').length
  const overdue = allTasks.filter(t => t.status !== 'Completed' && t.dueDate && t.dueDate < today).length
  const current = projects.find(p => p.id === selected)
  const filteredProjects = projects.filter(p =>
    (p.name + ' ' + (customers.find(c => c.id === p.customerId)?.name || '')).toLowerCase().includes(search.toLowerCase())
  )
  const filteredCustomers = customers.filter(c =>
    (c.name + ' ' + c.email).toLowerCase().includes(search.toLowerCase())
  )

  const addCustomer = async data => {
    try {
      const { error: insertError } = await supabase.from('customers').insert({
        name: data.name,
        company: data.industry || null,
        email: data.email || null
      })
      if (insertError) throw insertError
      await loadData()
      setModal(null)
    } catch (err) {
      setError(err.message || 'Could not add customer')
    }
  }

  const addProject = async data => {
    try {
      const { error: insertError } = await supabase.from('projects').insert({
        customer_id: data.customerId,
        name: data.name,
        status: 'active',
        start_date: data.startDate || null,
        due_date: data.dueDate || null
      })
      if (insertError) throw insertError
      await loadData()
      setModal(null)
      setPage('Projects')
    } catch (err) {
      setError(err.message || 'Could not create project')
    }
  }

  const addTask = async (projectId, data) => {
    try {
      const { error: insertError } = await supabase.from('tasks').insert({
        project_id: projectId,
        title: data.title,
        owner: data.owner || null,
        due_date: data.dueDate || null,
        status: toDbStatus(data.status)
      })
      if (insertError) throw insertError
      await loadData()
      setModal(null)
    } catch (err) {
      setError(err.message || 'Could not add task')
    }
  }

  const updateTask = async (projectId, taskId, patch) => {
    try {
      const dbPatch = {}
      if (patch.status) dbPatch.status = toDbStatus(patch.status)
      if (patch.owner !== undefined) dbPatch.owner = patch.owner
      if (patch.dueDate !== undefined) dbPatch.due_date = patch.dueDate || null
      dbPatch.updated_at = new Date().toISOString()
      const { error: updateError } = await supabase.from('tasks').update(dbPatch).eq('id', taskId)
      if (updateError) throw updateError
      await loadData()
    } catch (err) {
      setError(err.message || 'Could not update task')
    }
  }

  const deleteTask = async (projectId, taskId) => {
    try {
      const { error: deleteError } = await supabase.from('tasks').delete().eq('id', taskId)
      if (deleteError) throw deleteError
      await loadData()
    } catch (err) {
      setError(err.message || 'Could not delete task')
    }
  }

  const updateProject = async (id, patch) => {
    try {
      const dbPatch = {
        name: patch.name,
        customer_id: patch.customerId,
        start_date: patch.startDate || null,
        due_date: patch.dueDate || null,
        status: patch.status === 'Completed' ? 'completed' : 'active'
      }
      Object.keys(dbPatch).forEach(key => dbPatch[key] === undefined && delete dbPatch[key])
      const { error: updateError } = await supabase.from('projects').update(dbPatch).eq('id', id)
      if (updateError) throw updateError
      await loadData()
      setModal(null)
    } catch (err) {
      setError(err.message || 'Could not update project')
    }
  }

  const nav = [
    ['Overview', LayoutDashboard],
    ['Customers', Users],
    ['Projects', FolderKanban],
    ['Tasks', CheckSquare]
  ]
  return (
    <div className='app-shell'>
      <aside className={`sidebar ${mobileNav ? 'show' : ''}`}>
        <div className='brand'>
          <div className='brand-mark'>
            <Sparkles size={19} />
          </div>
          <span>
            onboard<span className='brand-light'>flow</span>
          </span>
        </div>
        <div className='workspace-label'>WORKSPACE</div>
        <div className='workspace'>
          <div className='workspace-avatar'>A</div>
          <div>
            <b>Acme Workspace</b>
            <small>Free plan</small>
          </div>
          <ChevronDown size={15} />
        </div>
        <nav>
          {nav.map(([label, Icon]) => (
            <button
              key={label}
              className={`nav-link ${page === label ? 'active' : ''}`}
              onClick={() => {
                setPage(label)
                setSelected(null)
                setMobileNav(false)
              }}
            >
              <Icon size={18} />
              {label}
              {label === 'Tasks' && (
                <span className='nav-count'>
                  {allTasks.filter(t => t.status !== 'Completed').length}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className='sidebar-bottom'>
          <button className='nav-link'>
            <Settings size={18} />
            Settings
          </button>
          <div className='profile'>
            <div className='avatar'>PS</div>
            <div>
              <b>Vikash</b>
              <small>Admin</small>
            </div>
            <MoreHorizontal size={18} />
          </div>
        </div>
      </aside>
      <main className='main'>
        <header className='topbar'>
          <button
            className='icon-btn mobile-menu'
            onClick={() => setMobileNav(!mobileNav)}
          >
            <Menu />
          </button>
          <div className='crumb'>
            Workspace <span>/</span> {selected ? 'Project details' : page}
          </div>
          <div className='top-actions'>
            <button className='icon-btn'>
              <Bell size={18} />
              <i />
            </button>
            <div className='top-avatar'>PS</div>
          </div>
        </header>
        <div className='content'>
          {error && <div className='form-hint' role='alert'>{error} <button className='text-btn' onClick={() => setError('')}>Dismiss</button></div>}
          {loading && <div className='empty'>Loading customers, projects and tasks from Supabase...</div>}
          {!loading && !error && <button className='text-btn' onClick={loadData}>Refresh data</button>}
          {selected && current ? (
            <ProjectDetail
              project={current}
              customer={customers.find(c => c.id === current.customerId)}
              onBack={() => setSelected(null)}
              onAdd={() => setModal({ type: 'task', projectId: current.id })}
              onUpdate={updateTask}
              onDelete={deleteTask}
              onEdit={() => setModal({ type: 'editProject', project: current })}
            />
          ) : (
            <>
              <div className='page-heading'>
                <div>
                  <div className='eyebrow'>YOUR ONBOARDING HUB</div>
                  <h1>
                    {page === 'Overview' ? 'Good morning, Vikash 👋' : page}
                  </h1>
                  <p>
                    {page === 'Overview'
                      ? 'Here’s what’s happening with your customers today.'
                      : page === 'Customers'
                      ? 'Manage your customer relationships and onboarding accounts.'
                      : page === 'Projects'
                      ? 'Track every customer onboarding project in one place.'
                      : 'See and manage all onboarding tasks across projects.'}
                  </p>
                </div>
                <button
                  className='primary-btn'
                  onClick={() =>
                    setModal({
                      type: page === 'Customers' ? 'customer' : 'project'
                    })
                  }
                >
                  <Plus size={17} />
                  {page === 'Customers' ? 'Add customer' : 'New project'}
                </button>
              </div>
              {page === 'Overview' && (
                <>
                  <div className='stats-grid'>
                    <Stat
                      icon={Users}
                      label='Total customers'
                      value={customers.length}
                      note='Across your workspace'
                      tone='purple'
                    />
                    <Stat
                      icon={FolderKanban}
                      label='Active projects'
                      value={active}
                      note={`${completed} completed`}
                      tone='blue'
                    />
                    <Stat
                      icon={CircleCheck}
                      label='Tasks completed'
                      value={`${done}/${allTasks.length}`}
                      note={`${
                        allTasks.length
                          ? Math.round((done / allTasks.length) * 100)
                          : 0
                      }% completion rate`}
                      tone='green'
                    />
                    <Stat
                      icon={AlertCircle}
                      label='Overdue tasks'
                      value={overdue}
                      note='Need your attention'
                      tone='orange'
                    />
                  </div>
                  <div className='section-grid'>
                    <section className='panel projects-panel'>
                      <div className='panel-head'>
                        <div>
                          <h2>Recent projects</h2>
                          <p>Keep an eye on onboarding progress</p>
                        </div>
                        <button
                          className='text-btn'
                          onClick={() => setPage('Projects')}
                        >
                          View all <ArrowUpRight size={15} />
                        </button>
                      </div>
                      <ProjectTable
                        projects={projects.slice(0, 4)}
                        customers={customers}
                        onSelect={setSelected}
                      />
                    </section>
                    <section className='panel activity-panel'>
                      <div className='panel-head'>
                        <div>
                          <h2>Task snapshot</h2>
                          <p>Across all active projects</p>
                        </div>
                      </div>
                      <div className='snapshot'>
                        <div className='snapshot-number'>
                          {allTasks.length
                            ? Math.round((done / allTasks.length) * 100)
                            : 0}
                          %
                        </div>
                        <div className='snapshot-copy'>
                          <b>Overall completion</b>
                          <span>
                            {done} of {allTasks.length} tasks completed
                          </span>
                        </div>
                      </div>
                      <div className='progress-track large'>
                        <span
                          style={{
                            width: `${
                              allTasks.length
                                ? (done / allTasks.length) * 100
                                : 0
                            }%`
                          }}
                        />
                      </div>
                      <div className='legend'>
                        <span>
                          <i className='dot green-dot' />
                          Completed <b>{done}</b>
                        </span>
                        <span>
                          <i className='dot blue-dot' />
                          In progress{' '}
                          <b>
                            {
                              allTasks.filter(t => t.status === 'In Progress')
                                .length
                            }
                          </b>
                        </span>
                        <span>
                          <i className='dot gray-dot' />
                          Pending{' '}
                          <b>
                            {
                              allTasks.filter(t => t.status === 'Pending')
                                .length
                            }
                          </b>
                        </span>
                      </div>
                      <div className='attention'>
                        <div className='attention-icon'>
                          <Clock3 size={17} />
                        </div>
                        <div>
                          <b>{overdue} overdue tasks</b>
                          <span>
                            Review deadlines and follow up with owners.
                          </span>
                        </div>
                        <button onClick={() => setPage('Tasks')}>Review</button>
                      </div>
                    </section>
                  </div>
                </>
              )}
              {page === 'Projects' && (
                <section className='panel full-panel'>
                  <div className='toolbar'>
                    <div className='searchbox'>
                      <Search size={17} />
                      <input
                        placeholder='Search projects or customers...'
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                      />
                    </div>
                    <span className='muted'>
                      {filteredProjects.length} projects
                    </span>
                  </div>
                  <ProjectTable
                    projects={filteredProjects}
                    customers={customers}
                    onSelect={setSelected}
                  />
                </section>
              )}
              {page === 'Customers' && (
                <section className='panel full-panel'>
                  <div className='toolbar'>
                    <div className='searchbox'>
                      <Search size={17} />
                      <input
                        placeholder='Search customers...'
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                      />
                    </div>
                    <span className='muted'>
                      {filteredCustomers.length} customers
                    </span>
                  </div>
                  <div className='table-wrap'>
                    <table>
                      <thead>
                        <tr>
                          <th>CUSTOMER</th>
                          <th>INDUSTRY</th>
                          <th>EMAIL</th>
                          <th>JOINED</th>
                          <th>PROJECTS</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCustomers.map(c => (
                          <tr key={c.id}>
                            <td>
                              <div className='customer-cell'>
                                <div className='customer-logo'>
                                  {c.name.slice(0, 1)}
                                </div>
                                <b>{c.name}</b>
                              </div>
                            </td>
                            <td>{c.industry}</td>
                            <td>{c.email}</td>
                            <td>{fmt(c.joined)}</td>
                            <td>
                              {
                                projects.filter(p => p.customerId === c.id)
                                  .length
                              }
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!filteredCustomers.length && (
                      <Empty text='No customers found.' />
                    )}
                  </div>
                </section>
              )}
              {page === 'Tasks' && (
                <section className='panel full-panel'>
                  <div className='toolbar'>
                    <div className='searchbox'>
                      <Search size={17} />
                      <input
                        placeholder='Search tasks...'
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                      />
                    </div>
                    <span className='muted'>{allTasks.length} tasks</span>
                  </div>
                  <div className='table-wrap'>
                    <table>
                      <thead>
                        <tr>
                          <th>TASK</th>
                          <th>PROJECT</th>
                          <th>OWNER</th>
                          <th>DUE DATE</th>
                          <th>STATUS</th>
                        </tr>
                      </thead>
                      <tbody>
                        {projects.flatMap(p =>
                          p.tasks
                            .filter(t =>
                              (t.title + ' ' + p.name)
                                .toLowerCase()
                                .includes(search.toLowerCase())
                            )
                            .map(t => (
                              <tr key={t.id}>
                                <td>
                                  <b>{t.title}</b>
                                </td>
                                <td>
                                  <button
                                    className='inline-link'
                                    onClick={() => setSelected(p.id)}
                                  >
                                    {p.name}
                                  </button>
                                </td>
                                <td>{t.owner}</td>
                                <td>{fmt(t.dueDate)}</td>
                                <td>
                                  <Status value={t.status} />
                                </td>
                              </tr>
                            ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </>
          )}
          <footer>
            © 2026 OnboardFlow{' '}
            <span>Built for smoother customer onboarding</span>
          </footer>
        </div>
      </main>
      {modal?.type === 'customer' && (
        <CustomerModal onClose={() => setModal(null)} onSave={addCustomer} />
      )}
      {modal?.type === 'project' && (
        <ProjectModal
          customers={customers}
          onClose={() => setModal(null)}
          onSave={addProject}
        />
      )}
      {modal?.type === 'task' && (
        <TaskModal
          onClose={() => setModal(null)}
          onSave={d => addTask(modal.projectId, d)}
        />
      )}
      {modal?.type === 'editProject' && (
        <EditProjectModal
          project={modal.project}
          customers={customers}
          onClose={() => setModal(null)}
          onSave={d => {
            updateProject(modal.project.id, d)
          }}
        />
      )}
    </div>
  )
}
function Stat ({ icon: Icon, label, value, note, tone }) {
  return (
    <div className='stat-card'>
      <div className={`stat-icon ${tone}`}>
        <Icon size={19} />
      </div>
      <div className='stat-label'>{label}</div>
      <div className='stat-value'>{value}</div>
      <div className='stat-note'>{note}</div>
    </div>
  )
}
function Status ({ value }) {
  let cls =
    value === 'Completed'
      ? 'complete'
      : value === 'In Progress'
      ? 'progress'
      : 'pending'
  return (
    <span className={`status ${cls}`}>
      <i />
      {value}
    </span>
  )
}
function ProjectTable ({ projects, customers, onSelect }) {
  return (
    <div className='table-wrap'>
      <table>
        <thead>
          <tr>
            <th>PROJECT</th>
            <th>CUSTOMER</th>
            <th>OWNER</th>
            <th>PROGRESS</th>
            <th>STATUS</th>
            <th>DUE DATE</th>
          </tr>
        </thead>
        <tbody>
          {projects.map(p => (
            <tr key={p.id} onClick={() => onSelect(p.id)} className='click-row'>
              <td>
                <b>{p.name}</b>
                <small className='subline'>{p.tasks.length} tasks</small>
              </td>
              <td>{customers.find(c => c.id === p.customerId)?.name || '—'}</td>
              <td>{p.owner}</td>
              <td>
                <div className='progress-cell'>
                  <div className='progress-track'>
                    <span style={{ width: pct(p) + '%' }} />
                  </div>
                  <small>{pct(p)}%</small>
                </div>
              </td>
              <td>
                <Status value={p.status} />
              </td>
              <td>{fmt(p.dueDate)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!projects.length && (
        <Empty text='No projects yet. Create your first onboarding project.' />
      )}
    </div>
  )
}
function Empty ({ text }) {
  return <div className='empty'>{text}</div>
}
function ProjectDetail ({
  project,
  customer,
  onBack,
  onAdd,
  onUpdate,
  onDelete,
  onEdit
}) {
  const [editing, setEditing] = useState(null)
  return (
    <>
      <button className='back-btn' onClick={onBack}>
        ← Back to projects
      </button>
      <div className='page-heading detail-heading'>
        <div>
          <div className='eyebrow'>PROJECT DETAILS</div>
          <h1>{project.name}</h1>
          <p>
            {customer?.name || 'Customer'} · Owner: {project.owner}
          </p>
        </div>
        <button className='secondary-btn' onClick={onEdit}>
          <Pencil size={15} /> Edit project
        </button>
      </div>
      <div className='detail-stats'>
        <div className='panel mini-stat'>
          <span>Project progress</span>
          <b>{pct(project)}%</b>
          <div className='progress-track large'>
            <span style={{ width: pct(project) + '%' }} />
          </div>
        </div>
        <div className='panel mini-stat'>
          <span>Total tasks</span>
          <b>{project.tasks.length}</b>
          <small>
            {project.tasks.filter(t => t.status === 'Completed').length}{' '}
            completed
          </small>
        </div>
        <div className='panel mini-stat'>
          <span>Start date</span>
          <b className='date-value'>{fmt(project.startDate)}</b>
        </div>
        <div className='panel mini-stat'>
          <span>Target completion</span>
          <b className='date-value'>{fmt(project.dueDate)}</b>
        </div>
      </div>
      <section className='panel full-panel task-panel'>
        <div className='panel-head'>
          <div>
            <h2>Onboarding checklist</h2>
            <p>Manage activities, owners and deadlines</p>
          </div>
          <button className='primary-btn small-btn' onClick={onAdd}>
            <Plus size={16} /> Add task
          </button>
        </div>
        <div className='table-wrap'>
          <table>
            <thead>
              <tr>
                <th>TASK</th>
                <th>OWNER</th>
                <th>DUE DATE</th>
                <th>STATUS</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {project.tasks.map(t => (
                <tr key={t.id}>
                  <td>
                    <b>{t.title}</b>
                  </td>
                  <td>{t.owner}</td>
                  <td>{fmt(t.dueDate)}</td>
                  <td>
                    <select
                      className='status-select'
                      value={t.status}
                      onChange={e =>
                        onUpdate(project.id, t.id, { status: e.target.value })
                      }
                    >
                      <option>Pending</option>
                      <option>In Progress</option>
                      <option>Completed</option>
                    </select>
                  </td>
                  <td>
                    <button
                      className='icon-btn'
                      title='Delete task'
                      onClick={() => onDelete(project.id, t.id)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!project.tasks.length && (
            <Empty text='No tasks yet. Add your first onboarding task.' />
          )}
        </div>
      </section>
    </>
  )
}
function Field ({ label, children }) {
  return (
    <label className='field'>
      <span>{label}</span>
      {children}
    </label>
  )
}
function CustomerModal ({ onClose, onSave }) {
  const [v, s] = useState({ name: '', email: '', industry: '' })
  return (
    <Modal title='Add customer' onClose={onClose}>
      <form
        onSubmit={e => {
          e.preventDefault()
          onSave(v)
        }}
      >
        <Field label='Company name'>
          <input
            required
            value={v.name}
            onChange={e => s({ ...v, name: e.target.value })}
            placeholder='e.g. Acme Technologies'
          />
        </Field>
        <Field label='Email address'>
          <input
            required
            type='email'
            value={v.email}
            onChange={e => s({ ...v, email: e.target.value })}
            placeholder='name@company.com'
          />
        </Field>
        <Field label='Industry'>
          <input
            required
            value={v.industry}
            onChange={e => s({ ...v, industry: e.target.value })}
            placeholder='e.g. Technology'
          />
        </Field>
        <div className='modal-actions'>
          <button type='button' className='secondary-btn' onClick={onClose}>
            Cancel
          </button>
          <button className='primary-btn'>Add customer</button>
        </div>
      </form>
    </Modal>
  )
}
function ProjectModal ({ customers, onClose, onSave }) {
  const [v, s] = useState({
    customerId: customers[0]?.id || '',
    name: '',
    owner: '',
    startDate: today,
    dueDate: ''
  })
  return (
    <Modal title='Create onboarding project' onClose={onClose}>
      <form
        onSubmit={e => {
          e.preventDefault()
          onSave(v)
        }}
      >
        <Field label='Customer'>
          <select
            required
            value={v.customerId}
            onChange={e => s({ ...v, customerId: e.target.value })}
          >
            {customers.map(c => (
              <option value={c.id} key={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label='Project name'>
          <input
            required
            value={v.name}
            onChange={e => s({ ...v, name: e.target.value })}
            placeholder='e.g. Acme – Platform Launch'
          />
        </Field>
        <Field label='Project owner'>
          <input
            required
            value={v.owner}
            onChange={e => s({ ...v, owner: e.target.value })}
            placeholder='Owner name'
          />
        </Field>
        <div className='form-row'>
          <Field label='Start date'>
            <input
              type='date'
              required
              value={v.startDate}
              onChange={e => s({ ...v, startDate: e.target.value })}
            />
          </Field>
          <Field label='Due date'>
            <input
              type='date'
              required
              min={v.startDate}
              value={v.dueDate}
              onChange={e => s({ ...v, dueDate: e.target.value })}
            />
          </Field>
        </div>
        <div className='modal-actions'>
          <button type='button' className='secondary-btn' onClick={onClose}>
            Cancel
          </button>
          <button className='primary-btn' disabled={!customers.length}>
            Create project
          </button>
        </div>
        {!customers.length && (
          <p className='form-hint'>Add a customer before creating a project.</p>
        )}
      </form>
    </Modal>
  )
}
function TaskModal ({ onClose, onSave }) {
  const [v, s] = useState({
    title: '',
    owner: '',
    dueDate: '',
    status: 'Pending'
  })
  return (
    <Modal title='Add onboarding task' onClose={onClose}>
      <form
        onSubmit={e => {
          e.preventDefault()
          onSave(v)
        }}
      >
        <Field label='Task name'>
          <input
            required
            value={v.title}
            onChange={e => s({ ...v, title: e.target.value })}
            placeholder='e.g. Configure customer account'
          />
        </Field>
        <Field label='Task owner'>
          <input
            required
            value={v.owner}
            onChange={e => s({ ...v, owner: e.target.value })}
            placeholder='Person or team'
          />
        </Field>
        <Field label='Due date'>
          <input
            type='date'
            value={v.dueDate}
            onChange={e => s({ ...v, dueDate: e.target.value })}
          />
        </Field>
        <Field label='Status'>
          <select
            value={v.status}
            onChange={e => s({ ...v, status: e.target.value })}
          >
            <option>Pending</option>
            <option>In Progress</option>
            <option>Completed</option>
          </select>
        </Field>
        <div className='modal-actions'>
          <button type='button' className='secondary-btn' onClick={onClose}>
            Cancel
          </button>
          <button className='primary-btn'>Add task</button>
        </div>
      </form>
    </Modal>
  )
}
function EditProjectModal ({ project, customers, onClose, onSave }) {
  const [v, s] = useState({
    name: project.name,
    owner: project.owner,
    customerId: project.customerId,
    startDate: project.startDate,
    dueDate: project.dueDate,
    status: project.status
  })
  return (
    <Modal title='Edit project' onClose={onClose}>
      <form
        onSubmit={e => {
          e.preventDefault()
          onSave(v)
        }}
      >
        <Field label='Project name'>
          <input
            required
            value={v.name}
            onChange={e => s({ ...v, name: e.target.value })}
          />
        </Field>
        <Field label='Customer'>
          <select
            value={v.customerId}
            onChange={e => s({ ...v, customerId: e.target.value })}
          >
            {customers.map(c => (
              <option value={c.id} key={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label='Project owner'>
          <input
            required
            value={v.owner}
            onChange={e => s({ ...v, owner: e.target.value })}
          />
        </Field>
        <div className='form-row'>
          <Field label='Start date'>
            <input
              type='date'
              value={v.startDate}
              onChange={e => s({ ...v, startDate: e.target.value })}
            />
          </Field>
          <Field label='Due date'>
            <input
              type='date'
              value={v.dueDate}
              onChange={e => s({ ...v, dueDate: e.target.value })}
            />
          </Field>
        </div>
        <Field label='Project status'>
          <select
            value={v.status}
            onChange={e => s({ ...v, status: e.target.value })}
          >
            <option>In Progress</option>
            <option>Completed</option>
          </select>
        </Field>
        <div className='modal-actions'>
          <button type='button' className='secondary-btn' onClick={onClose}>
            Cancel
          </button>
          <button className='primary-btn'>Save changes</button>
        </div>
      </form>
    </Modal>
  )
}

export default App;