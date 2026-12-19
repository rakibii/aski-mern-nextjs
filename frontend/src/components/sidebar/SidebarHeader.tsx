import Image from 'next/image';
import Link from 'next/link';
import { Menu, CopyMinus } from 'lucide-react';

interface Props {
  isCollapsed: boolean;
  onToggle: () => void;
  /** Runs when the logo is clicked, e.g. to close the phone menu. */
  onLogoClick?: () => void;
}

export default function SidebarHeader({ isCollapsed, onToggle, onLogoClick }: Props) {
  return (
    <div className="p-4 short:py-2">
      <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'justify-between'}`}>
        {!isCollapsed && (
          <Link href="/user/dashboard" aria-label="Aski home" onClick={onLogoClick}>
            <Image
              src="/assets/main-logo.svg"
              alt="Aski"
              width={120}
              height={30}
              className="mx-[10px]"
            />
          </Link>
        )}

        <button onClick={onToggle} className="p-1 rounded-lg hover:bg-gray-200 transition-colors">
          {isCollapsed ? <Menu size={20} /> : <CopyMinus size={20} />}
        </button>
      </div>
    </div>
  );
}
