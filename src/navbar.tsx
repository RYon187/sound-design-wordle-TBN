
import { Link } from "react-router-dom";
import { useAuth } from "./auth_context";

export const Navbar = () => {
  const { authUser, loading, logout } = useAuth();

  return (
    <nav className="navbar">
      <div className="nav-left">
        <Link to="/">Game</Link>
        <Link to="/leaderboards">Leaderboards</Link>

        {authUser && (
          <Link to="/dev">Dev</Link>
        )}
      </div>

      <div className="nav-right">
        {loading ? (
          <span>Loading...</span>
        ) : authUser ? (
          <>
            <span>{authUser.email}</span>
            <button onClick={() => void logout()}>
              Log Out
            </button>
          </>
        ) : (
          <Link to="/login">Sign In</Link>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
