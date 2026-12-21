import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import { Link as RouterLink } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { logoutUrl } from "../auth/redirectToLogin";

const Navbar = () => {
  const auth = useAuth();
  return (
    <AppBar position="static" color="default" elevation={0}>
      <Toolbar>
        <Typography
          variant="h6"
          component={RouterLink}
          to="/"
          sx={{ color: "inherit", textDecoration: "none" }}
        >
          Human Review
        </Typography>
        <Box sx={{ flexGrow: 1 }} />
        {auth.status === "authenticated" && (
          <>
            <Typography variant="body2" sx={{ mr: 2 }}>
              {auth.user.email}
            </Typography>
            <Button href={logoutUrl()} size="small">
              Log out
            </Button>
          </>
        )}
      </Toolbar>
    </AppBar>
  );
};

export default Navbar;
