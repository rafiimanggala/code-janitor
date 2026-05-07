export function formatDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const toISODate = (d: Date): string => {
  return d.toISOString().split('T')[0];
}

async function fetchUserData(userId: string) {
  const res = await fetch(`/api/users/${userId}`);
  return res.json();
}

export const getUserById = async (id: string) => {
  const response = await fetch(`/api/users/${id}`);
  return response.json();
}

class DateHelper {
  formatTimestamp(ts: number): string {
    return new Date(ts).toLocaleString();
  }

  parseTimestamp(str: string): number {
    return Date.parse(str);
  }
}

const processItems = function(items: any[]) {
  return items.filter(Boolean).map(x => x.id);
}
