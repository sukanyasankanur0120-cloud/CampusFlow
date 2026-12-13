"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Loader2,
  Search,
  UserCheck,
  UserPlus,
  UserX,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  adminUpdateUserRoleOrStatusAction,
  createPrivilegedUserAction,
  reviewFacultyApprovalAction,
} from "@/features/admin/actions";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormErrorBanner, FormField } from "@/components/shared/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ROLE_LABELS, type Profile, type UserRole } from "@/types/domain";

interface AdminUserRow extends Profile {
  department_name: string | null;
}

interface AdminUsersClientProps {
  users: AdminUserRow[];
  departments: Array<{ id: string; name: string; code: string }>;
  currentAdminId: string;
}

export function AdminUsersClient({
  users,
  departments,
  currentAdminId,
}: AdminUsersClientProps) {
  const router = useRouter();
  const [search, setSearch] = React.useState("");
  const [roleFilter, setRoleFilter] = React.useState("__all__");
  const [approvalFilter, setApprovalFilter] = React.useState("__all__");

  // Create Staff/Admin dialog
  const [createOpen, setCreateOpen] = React.useState(false);
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [newRole, setNewRole] = React.useState<"staff" | "warden" | "security" | "admin">("staff");
  const [hostelBlock, setHostelBlock] = React.useState("");
  const [departmentId, setDepartmentId] = React.useState("");
  const [empId, setEmpId] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [createErr, setCreateErr] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  // Role change or deactivate confirm
  const [pendingRoleChange, setPendingRoleChange] = React.useState<{
    user: AdminUserRow;
    nextRole: UserRole;
  } | null>(null);
  const [pendingToggleActive, setPendingToggleActive] =
    React.useState<AdminUserRow | null>(null);

  const pendingFaculty = users.filter((u) => u.approval_status === "pending");

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (q) {
        const hay =
          `${u.full_name} ${u.email} ${u.roll_or_employee_id ?? ""} ${u.department_name ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (roleFilter !== "__all__" && u.role !== roleFilter) return false;
      if (approvalFilter !== "__all__" && u.approval_status !== approvalFilter) return false;
      return true;
    });
  }, [approvalFilter, roleFilter, search, users]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setCreateErr(null);
    try {
      const res = await createPrivilegedUserAction({
        fullName,
        email,
        password,
        role: newRole,
        departmentId: departmentId || null,
        hostelBlock: hostelBlock || null,
        rollOrEmployeeId: empId,
        phone: phone || undefined,
      });
      if (!res.ok) {
        setCreateErr(res.error ?? "Failed to create account.");
        return;
      }
      setCreateOpen(false);
      setFullName("");
      setEmail("");
      setPassword("");
      setEmpId("");
      setPhone("");
      toast.success(`Created ${newRole} account for ${fullName}.`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleFacultyReview = async (userId: string, approve: boolean) => {
    setBusy(true);
    try {
      const res = await reviewFacultyApprovalAction({ userId, approve });
      if (!res.ok) {
        toast.error(res.error ?? "Failed to update approval.");
        return;
      }
      toast.success(approve ? "Faculty account approved." : "Faculty request declined.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const confirmRoleChange = async () => {
    if (!pendingRoleChange) return;
    setBusy(true);
    try {
      const res = await adminUpdateUserRoleOrStatusAction({
        userId: pendingRoleChange.user.id,
        role: pendingRoleChange.nextRole,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Failed to update role.");
        return;
      }
      setPendingRoleChange(null);
      toast.success("User role updated and logged to audit trail.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const confirmToggleActive = async () => {
    if (!pendingToggleActive) return;
    setBusy(true);
    try {
      const res = await adminUpdateUserRoleOrStatusAction({
        userId: pendingToggleActive.id,
        isActive: !pendingToggleActive.is_active,
      });
      if (!res.ok) {
        toast.error(res.error ?? "Failed to toggle active status.");
        return;
      }
      setPendingToggleActive(null);
      toast.success("Account status updated.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Pending Faculty Approval Queue */}
      {pendingFaculty.length > 0 ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 dark:border-amber-900 dark:bg-amber-950/40">
          <p className="text-sm font-semibold text-amber-950 dark:text-amber-200">
            Pending Faculty Verification ({pendingFaculty.length})
          </p>
          <div className="mt-3 divide-y divide-amber-200/70 dark:divide-amber-900/50">
            {pendingFaculty.map((u) => (
              <div
                key={u.id}
                className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="text-xs">
                  <p className="font-semibold text-foreground">
                    {u.full_name} &middot;{" "}
                    <span className="font-mono">{u.roll_or_employee_id ?? "No ID"}</span>
                  </p>
                  <p className="text-muted-foreground">
                    {u.email} &middot; {u.department_name ?? "No department"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="brand"
                    size="sm"
                    disabled={busy}
                    onClick={() => void handleFacultyReview(u.id, true)}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve Faculty
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => void handleFacultyReview(u.id, false)}
                    className="text-destructive"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Decline
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, or roll/emp ID..."
              className="pl-9"
            />
          </div>
          <div className="w-40">
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger aria-label="Filter by role">
                <SelectValue placeholder="Role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All Roles</SelectItem>
                <SelectItem value="student">Student</SelectItem>
                <SelectItem value="faculty">Faculty</SelectItem>
                <SelectItem value="warden">Hostel Warden</SelectItem>
                <SelectItem value="staff">Staff</SelectItem>
                <SelectItem value="security">Campus Security</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="w-40">
            <Select value={approvalFilter} onValueChange={setApprovalFilter}>
              <SelectTrigger aria-label="Filter by approval">
                <SelectValue placeholder="Approval" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All Approvals</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <Button type="button" variant="brand" onClick={() => setCreateOpen(true)}>
          <UserPlus className="h-4 w-4" />
          Create Staff / Admin
        </Button>
      </div>

      {/* Users Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-border bg-secondary/50 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">ID &amp; Department</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((user) => (
                <tr key={user.id} className="hover:bg-secondary/30">
                  <td className="px-4 py-3">
                    <p className="font-medium text-foreground">{user.full_name}</p>
                    <p className="text-xs text-muted-foreground">{user.email}</p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-mono text-foreground">
                      {user.roll_or_employee_id ?? "—"}
                    </p>
                    <p className="text-muted-foreground">
                      {user.department_name ?? "Unassigned"}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="w-36">
                      <Select
                        value={user.role}
                        disabled={user.id === currentAdminId || busy}
                        onValueChange={(nextRole) =>
                          setPendingRoleChange({
                            user,
                            nextRole: nextRole as UserRole,
                          })
                        }
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {(
                            ["student", "faculty", "warden", "staff", "security", "admin"] as const
                          ).map((r) => (
                              <SelectItem key={r} value={r}>
                                {ROLE_LABELS[r]}
                              </SelectItem>
                            )
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant={user.is_active ? "success" : "danger"}>
                        {user.is_active ? "Active" : "Inactive"}
                      </Badge>
                      {user.approval_status !== "approved" ? (
                        <Badge variant="warning" className="capitalize">
                          {user.approval_status}
                        </Badge>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={user.id === currentAdminId || busy}
                      onClick={() => setPendingToggleActive(user)}
                      className={user.is_active ? "text-destructive" : "text-success"}
                    >
                      {user.is_active ? (
                        <>
                          <UserX className="h-3.5 w-3.5" />
                          Deactivate
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-3.5 w-3.5" />
                          Activate
                        </>
                      )}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Staff / Admin Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Provision Staff or Admin Account</DialogTitle>
            <DialogDescription>
              Created server-side via verified Admin service role and recorded in the
              audit log.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateUser} className="space-y-4">
            <FormErrorBanner message={createErr} />
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="new-user-name" label="Full Name" required>
                <Input
                  id="new-user-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </FormField>
              <FormField id="new-user-role" label="Role" required>
                <Select
                  value={newRole}
                  onValueChange={(v) =>
                    setNewRole(v as "staff" | "warden" | "security" | "admin")
                  }
                >
                  <SelectTrigger id="new-user-role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="staff">Operations Staff</SelectItem>
                    <SelectItem value="warden">Hostel Warden</SelectItem>
                    <SelectItem value="security">Campus Security</SelectItem>
                    <SelectItem value="admin">Administrator</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>
            <FormField id="new-user-email" label="Campus Email" required>
              <Input
                id="new-user-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </FormField>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="new-user-emp" label="Employee ID" required>
                <Input
                  id="new-user-emp"
                  placeholder="STF-MNT-305"
                  value={empId}
                  onChange={(e) => setEmpId(e.target.value)}
                  required
                />
              </FormField>
              <FormField id="new-user-phone" label="Phone (optional)">
                <Input
                  id="new-user-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </FormField>
            </div>
            <FormField id="new-user-dept" label="Department">
              <Select value={departmentId} onValueChange={setDepartmentId}>
                <SelectTrigger id="new-user-dept">
                  <SelectValue placeholder="Select department" />
                </SelectTrigger>
                <SelectContent>
                  {departments.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name} ({d.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            {newRole === "warden" ? (
              <FormField id="new-user-hostel" label="Assigned Hostel Block">
                <Input
                  id="new-user-hostel"
                  placeholder="e.g. Hostel Block A (Boys)"
                  value={hostelBlock}
                  onChange={(e) => setHostelBlock(e.target.value)}
                />
              </FormField>
            ) : null}
            <FormField id="new-user-pw" label="Initial Password" required>
              <Input
                id="new-user-pw"
                type="password"
                placeholder="Min 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </FormField>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button type="submit" variant="brand" disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Create Account
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(pendingRoleChange)}
        onOpenChange={(o) => !o && setPendingRoleChange(null)}
        title="Confirm Role Change"
        description={`Change ${pendingRoleChange?.user.full_name}'s role from ${pendingRoleChange?.user.role} to ${pendingRoleChange?.nextRole}? This privilege change is recorded in audit_logs.`}
        confirmLabel="Change Role"
        destructive
        loading={busy}
        onConfirm={confirmRoleChange}
      />

      <ConfirmDialog
        open={Boolean(pendingToggleActive)}
        onOpenChange={(o) => !o && setPendingToggleActive(null)}
        title={
          pendingToggleActive?.is_active ? "Deactivate User?" : "Reactivate User?"
        }
        description={
          pendingToggleActive?.is_active
            ? `${pendingToggleActive.full_name} will immediately lose access to CampusFlow.`
            : `Restore access for ${pendingToggleActive?.full_name}.`
        }
        confirmLabel={pendingToggleActive?.is_active ? "Deactivate" : "Reactivate"}
        destructive={Boolean(pendingToggleActive?.is_active)}
        loading={busy}
        onConfirm={confirmToggleActive}
      />
    </div>
  );
}
