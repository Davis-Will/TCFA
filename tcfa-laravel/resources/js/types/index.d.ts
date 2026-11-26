export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  isSuperAdmin?: boolean;
  isSchoolAdmin?: boolean;
  isTeacher?: boolean;
  isStudent?: boolean;
  school?: {
    id: string;
    name: string;
    code: string;
  } | null;
}

export interface PageProps {
  auth: {
    user: User | null;
  };
  flash: {
    success?: string | null;
    error?: string | null;
  };
  [key: string]: unknown;
}
