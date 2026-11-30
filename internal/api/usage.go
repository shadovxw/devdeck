package api

import (
	"net/http"

	"github.com/labstack/echo/v4"

	"github.com/shadovxw/devdeck/internal/usage"
	"github.com/shadovxw/devdeck/sdk/proc"
)

// registerUsage adds the Overview page's readings. Both are read-only and take no input.
//
//	GET /system/usage    CPU, memory and disks
//	GET /system/docker   Docker's containers and disk (slower: it asks the docker program)
func registerUsage(g *echo.Group) {
	g.GET("/system/usage", func(c echo.Context) error {
		m, err := usage.ReadMachine(c.Request().Context())
		if err != nil {
			c.Logger().Error(oneLine(err))
			return echo.NewHTTPError(http.StatusInternalServerError, "this computer's usage couldn't be read")
		}
		return c.JSON(http.StatusOK, m)
	})
	g.GET("/system/docker", func(c echo.Context) error {
		return c.JSON(http.StatusOK, usage.ReadDocker(c.Request().Context(), proc.Run))
	})
}
