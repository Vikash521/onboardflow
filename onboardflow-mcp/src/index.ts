
import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

interface Env {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
}

function createServer(env: Env) {
  const server = new McpServer({
    name: "OnboardFlow",
    version: "1.0.0",
  });

  // Common Supabase REST API helper
  async function supabaseRequest(
    table: string,
    method: string,
    body?: unknown,
    query = ""
  ) {
    const url = `${env.SUPABASE_URL}/rest/v1/${table}${query}`;

    const response = await fetch(url, {
      method,
      headers: {
        "Content-Type": "application/json",
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        Prefer: "return=representation",
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    const responseText = await response.text();

    if (!response.ok) {
      throw new Error(`Supabase error (${response.status}): ${responseText}`);
    }

    return responseText ? JSON.parse(responseText) : [];
  }

  // 1. Create customer and onboarding project
  server.registerTool(
    "create_onboarding_project",
    {
      description:
        "Create a customer and an onboarding project in OnboardFlow.",
      inputSchema: z.object({
        customer_name: z.string().min(1),
        company: z.string().optional(),
        email: z.string().email().optional(),
        project_name: z.string().min(1),
        description: z.string().optional(),
        start_date: z.string().optional(),
        due_date: z.string().optional(),
      }),
    },
    async (input) => {
      const customerRows = await supabaseRequest(
        "customers",
        "POST",
        {
          name: input.customer_name,
          company: input.company ?? null,
          email: input.email ?? null,
        }
      );

      const customer = customerRows[0];

      if (!customer?.id) {
        throw new Error("Customer creation did not return an ID.");
      }

      const projectRows = await supabaseRequest(
        "projects",
        "POST",
        {
          customer_id: customer.id,
          name: input.project_name,
          description: input.description ?? null,
          status: "active",
          start_date: input.start_date ?? null,
          due_date: input.due_date ?? null,
        }
      );

      const project = projectRows[0];

      if (!project?.id) {
        throw new Error("Project creation did not return an ID.");
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                message: "Customer and onboarding project created successfully.",
                customer,
                project,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // 2. Add a task to a project
  server.registerTool(
    "add_onboarding_task",
    {
      description: "Add a new task to an existing onboarding project.",
      inputSchema: z.object({
        project_id: z.string().uuid(),
        title: z.string().min(1),
        owner: z.string().optional(),
        due_date: z.string().optional(),
      }),
    },
    async (input) => {
      const rows = await supabaseRequest(
        "tasks",
        "POST",
        {
          project_id: input.project_id,
          title: input.title,
          owner: input.owner ?? null,
          due_date: input.due_date ?? null,
          status: "pending",
        }
      );

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                message: "Task created successfully.",
                task: rows[0],
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // 3. Update task status
  server.registerTool(
    "update_task_status",
    {
      description: "Update the status of an onboarding task.",
      inputSchema: z.object({
        task_id: z.string().uuid(),
        status: z.enum(["pending", "in_progress", "completed"]),
      }),
    },
    async (input) => {
      const rows = await supabaseRequest(
        "tasks",
        "PATCH",
        {
          status: input.status,
          updated_at: new Date().toISOString(),
        },
        `?id=eq.${encodeURIComponent(input.task_id)}`
      );

      if (!rows.length) {
        throw new Error("Task not found.");
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                message: "Task status updated successfully.",
                task: rows[0],
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // 4. Get project details, tasks and progress
  server.registerTool(
    "get_onboarding_status",
    {
      description:
        "Get onboarding project details, tasks and completion progress.",
      inputSchema: z.object({
        project_id: z.string().uuid(),
      }),
    },
    async (input) => {
      const projectRows = await supabaseRequest(
        "projects",
        "GET",
        undefined,
        `?id=eq.${encodeURIComponent(input.project_id)}&select=*`
      );

      if (!projectRows.length) {
        throw new Error("Project not found.");
      }

      const taskRows = await supabaseRequest(
        "tasks",
        "GET",
        undefined,
        `?project_id=eq.${encodeURIComponent(input.project_id)}&select=*&order=created_at.asc`
      );

      const totalTasks = taskRows.length;
      const completedTasks = taskRows.filter(
        (task: { status: string }) => task.status === "completed"
      ).length;

      const progress =
        totalTasks === 0
          ? 0
          : Number(((completedTasks / totalTasks) * 100).toFixed(2));

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                project: projectRows[0],
                total_tasks: totalTasks,
                completed_tasks: completedTasks,
                pending_tasks: totalTasks - completedTasks,
                progress_percentage: progress,
                tasks: taskRows,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  return server;
}

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const handler = createMcpHandler(() => createServer(env));
    return handler(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
