import Container from "@mui/material/Container";
import CssBaseline from "@mui/material/CssBaseline";
import { ThemeProvider } from "@mui/material/styles";
import Typography from "@mui/material/Typography";
import { createBrowserRouter, Outlet, RouterProvider } from "react-router-dom";
import { ApiClientProvider } from "./api/ApiClientContext";
import { AuthProvider } from "./auth/AuthContext";
import PrivateRoute from "./auth/PrivateRoute";
import HomePage from "./HomePage";
import ReviewPage from "./review/ReviewPage";
import Navbar from "./shared/Navbar";
import theme from "./theme";

/** Every page needs a login: the API only serves allowlisted reviewers. */
const Layout = () => (
  <>
    <Navbar />
    <Container maxWidth="md" sx={{ py: 4 }}>
      <PrivateRoute>
        <Outlet />
      </PrivateRoute>
    </Container>
  </>
);

const router = createBrowserRouter([
  {
    path: "/",
    element: <Layout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "review/:reviewId", element: <ReviewPage /> },
      { path: "*", element: <Typography>Page not found.</Typography> },
    ],
  },
]);

const App = () => (
  <ThemeProvider theme={theme}>
    <CssBaseline />
    <ApiClientProvider>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </ApiClientProvider>
  </ThemeProvider>
);

export default App;
