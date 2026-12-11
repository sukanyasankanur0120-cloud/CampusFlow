"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Camera, KeyRound, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import {
  changePasswordAction,
  updateProfileAction,
  uploadAvatarAction,
} from "@/features/profile/actions";
import { compressImageFile } from "@/lib/image-compression";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FormErrorBanner, FormField } from "@/components/shared/form-field";
import { getInitials } from "@/lib/utils";
import { ROLE_LABELS, type Profile } from "@/types/domain";

interface ProfileEditorProps {
  profile: Profile;
  departmentName: string | null;
}

export function ProfileEditor({ profile, departmentName }: ProfileEditorProps) {
  const router = useRouter();
  const fileRef = React.useRef<HTMLInputElement | null>(null);

  const [fullName, setFullName] = React.useState(profile.full_name);
  const [phone, setPhone] = React.useState(profile.phone ?? "");
  const [avatarUrl, setAvatarUrl] = React.useState(profile.avatar_url);
  const [savingProfile, setSavingProfile] = React.useState(false);
  const [uploadingAvatar, setUploadingAvatar] = React.useState(false);
  const [profileError, setProfileError] = React.useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [savingPassword, setSavingPassword] = React.useState(false);
  const [passwordError, setPasswordError] = React.useState<string | null>(null);

  const handleAvatarPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    setUploadingAvatar(true);
    try {
      const compressed = await compressImageFile(picked, {
        maxDimension: 512,
        maxSizeBytes: 2 * 1024 * 1024,
      });
      const fd = new FormData();
      fd.set("avatar", compressed);
      const res = await uploadAvatarAction(fd);
      if (!res.ok) {
        toast.error(res.error ?? "Failed to upload avatar.");
        return;
      }
      if (res.avatarUrl) setAvatarUrl(res.avatarUrl);
      toast.success("Profile photo updated.");
      router.refresh();
    } finally {
      setUploadingAvatar(false);
      e.target.value = "";
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileError(null);
    try {
      const res = await updateProfileAction({ fullName, phone });
      if (!res.ok) {
        setProfileError(res.error ?? "Failed to update profile.");
        return;
      }
      toast.success("Profile saved.");
      router.refresh();
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    setPasswordError(null);
    try {
      const res = await changePasswordAction({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      if (!res.ok) {
        setPasswordError(res.error ?? "Failed to change password.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password updated successfully.");
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Avatar & Identity Card */}
      <Card className="lg:col-span-4">
        <CardHeader className="items-center text-center">
          <div className="relative">
            <Avatar className="h-24 w-24 border-2 border-border">
              {avatarUrl ? <AvatarImage src={avatarUrl} alt={fullName} /> : null}
              <AvatarFallback className="text-xl">{getInitials(fullName)}</AvatarFallback>
            </Avatar>
            <button
              type="button"
              disabled={uploadingAvatar}
              onClick={() => fileRef.current?.click()}
              aria-label="Upload new avatar"
              className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full bg-brand-blue text-white shadow-md hover:bg-blue-600 cursor-pointer disabled:opacity-50"
            >
              {uploadingAvatar ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Camera className="h-4 w-4" />
              )}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handleAvatarPick(e)}
              className="hidden"
            />
          </div>
          <CardTitle className="mt-3 text-lg">{profile.full_name}</CardTitle>
          <CardDescription>{profile.email}</CardDescription>
          <div className="mt-2 flex flex-wrap justify-center gap-1.5">
            <Badge variant="info">{ROLE_LABELS[profile.role]}</Badge>
            {profile.roll_or_employee_id ? (
              <Badge variant="outline" className="font-mono">
                {profile.roll_or_employee_id}
              </Badge>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="border-t border-border pt-4 text-xs space-y-2 text-muted-foreground">
          <div className="flex justify-between">
            <span>Department</span>
            <span className="font-medium text-foreground">
              {departmentName ?? "Unassigned"}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Account Status</span>
            <span className="font-medium capitalize text-success">
              {profile.approval_status}
            </span>
          </div>
          <p className="pt-2 text-[11px]">
            Role and department assignments are managed by Campus Administration.
          </p>
        </CardContent>
      </Card>

      {/* Edit Details + Change Password */}
      <div className="space-y-6 lg:col-span-8">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Personal Information</CardTitle>
            <CardDescription>
              Update your display name and campus contact phone number.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleProfileSave} className="space-y-4">
              <FormErrorBanner message={profileError} />
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="profile-name" label="Full Name" required>
                  <Input
                    id="profile-name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    disabled={savingProfile}
                    required
                  />
                </FormField>
                <FormField id="profile-phone" label="Phone Number">
                  <Input
                    id="profile-phone"
                    type="tel"
                    placeholder="+91-9800000000"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    disabled={savingProfile}
                  />
                </FormField>
              </div>
              <Button type="submit" variant="brand" size="sm" disabled={savingProfile}>
                {savingProfile ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save Changes
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Change Password</CardTitle>
            <CardDescription>
              Verify your current password before setting a new one.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handlePasswordSave} className="space-y-4">
              <FormErrorBanner message={passwordError} />
              <FormField id="pw-current" label="Current Password" required>
                <Input
                  id="pw-current"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  disabled={savingPassword}
                  required
                />
              </FormField>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="pw-new" label="New Password" required>
                  <Input
                    id="pw-new"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Min 8 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    disabled={savingPassword}
                    required
                  />
                </FormField>
                <FormField id="pw-confirm" label="Confirm New Password" required>
                  <Input
                    id="pw-confirm"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={savingPassword}
                    required
                  />
                </FormField>
              </div>
              <Button type="submit" variant="outline" size="sm" disabled={savingPassword}>
                {savingPassword ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <KeyRound className="h-4 w-4" />
                )}
                Update Password
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
